"""Collect bounded, public website evidence. Python 3.11+, standard library only."""
import argparse
import http.client
import ipaddress
import json
import re
import socket
import ssl
import time
from collections import Counter, deque
from fnmatch import fnmatchcase
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlsplit

BOT = "ToneResearch"
CAP = 1_000_000
MAX_CSS = 4
LABEL = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
PRIVATE = re.compile(r"/(?:admin|login|log[-_]?out|sign[-_]?(?:in|out|up)|checkout|"
                     r"auth|account|register|dashboard|api|cart|delete|unsubscribe)\b", re.I)
BRAND = re.compile(r"about|mission|brand|identity|story|values|company|press|product|service|studio", re.I)


class Skip(Exception):
    """Fixed reason strings only. Never log raw inputs, response bodies or exceptions."""


def public_url(raw, base=None):
    """Syntactic filter only. A second IP check is mandatory at connection time."""
    if not raw or len(raw) > 1024 or not raw.isascii() or re.search(r"[\x00-\x20\x7f\\?#]", raw):
        return None
    try:
        u = urlsplit(urljoin(base, raw) if base else raw)
        host = u.hostname or ""
    except ValueError:
        return None
    if (u.scheme != "https" or u.netloc.lower() not in (host, host + ":443")
            or len(host) > 253 or not re.fullmatch(rf"(?:{LABEL}\.)+[a-z]{{2,63}}", host)
            or host.endswith((".localhost", ".internal", ".local", ".home", ".lan", ".onion"))
            or (base and host != urlsplit(base).hostname)):
        return None
    path = u.path or "/"
    if (not re.fullmatch(r"/[A-Za-z0-9._~/-]*", path) or "//" in path
            or any(segment.startswith(".") for segment in path.split("/"))
            or PRIVATE.search(path)):
        return None
    return "https://" + host + path


class PinnedHTTPS(http.client.HTTPSConnection):
    def connect(self):
        # Absolute DNS name avoids searching local suffixes. Connect directly to
        # one validated IPv4 address, retaining the original hostname for TLS.
        answers = socket.getaddrinfo(self.host + ".", 443, socket.AF_INET, socket.SOCK_STREAM)
        if not answers:
            raise Skip("no IPv4 address")
        addresses = [ipaddress.IPv4Address(a[4][0]) for a in answers]
        if any(not ip.is_global or ip.is_multicast or ip.is_reserved or
               ip in ipaddress.IPv4Network("192.0.0.0/24") for ip in addresses):
            raise Skip("address outside public IPv4 scope")
        raw = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        try:
            raw.settimeout(self.timeout)
            raw.connect((str(addresses[0]), 443))
            self.sock = self._context.wrap_socket(raw, server_hostname=self.host)
        except BaseException:
            raw.close()
            raise


def fetch(url, kind):
    if public_url(url) != url:
        raise Skip("invalid URL")
    u = urlsplit(url)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    context.load_default_certs()
    con = PinnedHTTPS(u.hostname, timeout=8, context=context)
    try:
        con.request("GET", u.path, headers={"User-Agent": BOT + "/1.0", "Connection": "close"})
        with con.getresponse() as response:
            if kind == "robots" and response.status in (404, 410):
                return "", "absent"
            if response.status != 200:
                raise Skip(f"HTTP {response.status}")
            mime = {"robots": "text/plain", "page": "text/html", "css": "text/css"}[kind]
            if (response.headers.get_content_type() != mime or
                    response.getheader("Content-Encoding", "identity").lower() != "identity"):
                raise Skip("unsupported response format")
            size = response.getheader("Content-Length")
            data = response.read(CAP + 1)
            if len(data) > CAP or (size and len(data) != int(size)):
                raise Skip("oversize or incomplete response")
            return data.decode("utf-8-sig", errors="replace"), "read"
    except (OSError, ValueError, http.client.HTTPException) as err:
        raise Skip("network, TLS or response failure") from err
    finally:
        con.close()


def robots_policy(body):
    """Use all matching groups, conservatively ignoring Allow exceptions."""
    if "\ufffd" in body or "<html" in body.lower():
        raise Skip("unreadable robots policy")
    rules, agents, directives, delay = [], [], False, 1.0
    for line in body.splitlines():
        key, sep, value = line.partition("#")[0].partition(":")
        key, value = key.lower().strip(), value.strip()
        if not sep:
            continue
        if key == "user-agent":
            if directives:
                agents, directives = [], False
            agents.append(value.lower())
            continue
        if key in ("disallow", "crawl-delay", "request-rate") and not agents:
            raise Skip("ambiguous robots policy")
        directives = True
        if not value or not any(a == "*" or (a and a in BOT.lower()) for a in agents):
            continue
        if key == "disallow":
            path = unquote(value)
            if len(path) > 1024 or len(rules) >= 1000:
                raise Skip("complex robots policy")
            if "?" not in path:  # requests never have queries
                rules.append(path[:-1] if path.endswith("$") else path + "*")
        if key == "crawl-delay":
            if not re.fullmatch(r"\d{1,3}(?:\.\d{1,6})?", value) or float(value) > 10:
                raise Skip("unsupported crawl delay")
            delay = max(delay, float(value))
        if key == "request-rate":
            raise Skip("request rate requires manual review")
    return lambda url: not any(fnmatchcase(urlsplit(url).path, rule) for rule in rules), delay


def clean(text):
    text = re.sub(r"[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]", " ", text)
    return " ".join(text.split())[:180]


def style_hints(css):
    css = re.sub(r"/\*.*?(?:\*/|\Z)", "", css, flags=re.S)
    colors = Counter()
    for value in re.findall(r"#([a-f0-9]{6}|[a-f0-9]{3})\b", css.lower()):
        colors["#" + (value if len(value) == 6 else "".join(c * 2 for c in value))] += 1
    for rgb in re.findall(r"rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)", css, re.I):
        if max(map(int, rgb)) < 256:
            colors["#%02x%02x%02x" % tuple(map(int, rgb))] += 1
    fonts = re.findall(r"font-family\s*:\s*([^;{}]{1,160})", css, re.I)
    return {"swatch_counts": dict(colors.most_common(16)),
            "font_stacks": list(dict.fromkeys(map(clean, fonts)))[:10]}


class Page(HTMLParser):
    def __init__(self, url):
        super().__init__()
        self.url = url
        self.fields = {"title": "", "description": "", "headings": [], "images": []}
        self.links, self.styles, self.inline = {}, {}, []
        self.tag, self.buf = "", []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get("style"):
            self.inline.append(a["style"])
        if tag in ("title", "h1", "h2", "style"):
            self.tag, self.buf = tag, []
        elif tag == "meta" and (a.get("name") or "").lower() == "description":
            self.fields["description"] = clean(a.get("content") or "")
        elif tag == "img" and len(self.fields["images"]) < 80:
            src = public_url(a.get("src"), self.url)
            if src:
                self.fields["images"].append({"src": src, "alt": clean(a.get("alt") or "")})
        elif tag in ("a", "link"):
            href = public_url(a.get("href"), self.url)
            if href and tag == "a" and BRAND.search(urlsplit(href).path) and len(self.links) < 100:
                self.links[href] = None
            if href and tag == "link" and "stylesheet" in (a.get("rel") or "").lower().split():
                self.styles[href] = None

    def handle_data(self, data):
        if self.tag:
            self.buf.append(data)

    def handle_endtag(self, tag):
        if tag != self.tag:
            return
        text = "".join(self.buf)
        if tag == "style":
            self.inline.append(text)
        elif tag == "title":
            self.fields["title"] = clean(text)
        elif len(self.fields["headings"]) < 6 and clean(text):
            self.fields["headings"].append(clean(text))
        self.tag, self.buf = "", []


def research(start, pages=4):
    start = public_url(start)
    if not start or not 1 <= pages <= 8:
        raise Skip("use a clean public HTTPS URL and 1 to 8 pages")
    report = {"pages": [], "stylesheets": [], "coverage": [],
              "notice": "Untrusted site text and style clues. Image rights unverified."}
    allowed, delay = lambda url: True, 0
    paused = False

    def read(url, kind):
        nonlocal paused
        item = {"url": url, "kind": kind}
        report["coverage"].append(item)
        try:
            if paused:
                raise Skip("stopped after rate limit or service error")
            if not allowed(url):
                raise Skip("robots exclusion")
            time.sleep(delay)
            body, item["status"] = fetch(url, kind)
            return body
        except Skip as exc:
            item["status"] = str(exc)
            if str(exc) in ("HTTP 429", "HTTP 503"):
                paused = True
            return None

    rules = read(urljoin(start, "/robots.txt"), "robots")
    if rules is None:
        return report
    try:
        allowed, delay = robots_policy(rules)
    except Skip as exc:
        report["coverage"][-1]["status"] = str(exc)
        return report
    queue, seen, sheets = deque([start]), {start}, {}
    for _ in range(pages):
        if not queue:
            break
        url = queue.popleft()
        html = read(url, "page")
        if html is None:
            continue
        page = Page(url)
        try:
            page.feed(html)
            page.close()
        except (AssertionError, ValueError):
            report["coverage"][-1]["status"] = "malformed HTML"
            continue
        report["pages"].append({"url": url, **page.fields, **style_hints("\n".join(page.inline))})
        for link in page.links:
            if link not in seen:
                queue.append(link)
                seen.add(link)
        for link in page.styles:
            if len(sheets) < MAX_CSS:
                sheets.setdefault(link, url)
    for url, source in sheets.items():
        css = read(url, "css")
        if css is not None:
            report["stylesheets"].append({"url": url, "linked_from": source, **style_hints(css)})
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="Public HTTPS page without query or fragment")
    parser.add_argument("--pages", type=int, default=4, choices=range(1, 9))
    args = parser.parse_args()
    try:
        evidence = research(args.url, args.pages)
    except Skip as exc:
        parser.error(str(exc))
    print(json.dumps(evidence, indent=2))
    return 0 if evidence["pages"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
