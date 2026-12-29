"""Offline tests only. Run with python -B tests/test_research.py."""
import importlib.util
from pathlib import Path
import ssl
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1] / "plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/scripts/research.py"
spec = importlib.util.spec_from_file_location("tone_research", SCRIPT)
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)
ROOT = "https://example.com/"


class ResearchTests(unittest.TestCase):
    def setUp(self):
        # No test may use a real socket or resolve a real hostname.
        self.dns = self.enterContext(patch.object(r.socket, "getaddrinfo", return_value=[]))
        self.sock = self.enterContext(patch.object(r.socket, "socket"))
        self.sleep = self.enterContext(patch.object(r.time, "sleep"))

    def test_explicit_scope(self):
        for url in ("file:///tmp/file", "https://127.0.0.1/", "https://[::1]/",
                    "https://host.local/", "https://localhost", "http://example.com/",
                    "https://example.com:99/", "https://user@example.com/",
                    ROOT + "?session", ROOT + "#anchor", ROOT + "login",
                    ROOT + "about%2ffile", ROOT + "account/brand", ROOT + ".private",
                    ROOT + "about\n", ROOT + "about;key", "https://example.com\\@other.org"):
            with self.subTest(url=url):
                with self.assertRaises(r.Skip):
                    r.research(url)
        self.dns.assert_not_called()
        self.assertEqual(r.public_url("https://EXAMPLE.com:443"), ROOT)
        self.assertIsNone(r.public_url("//other.org/about", ROOT))
        self.assertIsNone(r.public_url("https://sub.example.com/", ROOT))

    def test_dns_requires_all_answers_public(self):
        for ip in ("127.0.0.1", "10.0.0.5", "172.16.0.5", "192.168.1.1", "169.254.169.254",
                   "100.64.0.1", "0.0.0.0", "224.0.0.1", "192.0.0.9", "203.0.113.5"):
            with self.subTest(ip=ip):
                self.dns.return_value = [(0, 0, 0, "", (a, 443)) for a in ("8.8.8.8", ip)]
                with self.assertRaises(r.Skip):
                    r.PinnedHTTPS("example.com").connect()
        self.sock.assert_not_called()

    def test_tls_uses_hostname_and_pinned_address(self):
        self.dns.return_value = [(0, 0, 0, "", ("8.8.8.8", 443))]
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        con = r.PinnedHTTPS("example.com", timeout=8, context=context)
        with patch.object(context, "wrap_socket") as tls:
            con.connect()
            self.dns.assert_called_once_with("example.com.", 443, r.socket.AF_INET, r.socket.SOCK_STREAM)
            self.sock.return_value.connect.assert_called_once_with(("8.8.8.8", 443))
            tls.assert_called_once_with(self.sock.return_value, server_hostname="example.com")
            self.assertTrue(context.check_hostname)
            self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)

    def test_redirects_and_oversized_responses(self):
        with patch.object(r, "PinnedHTTPS") as cls:
            response = cls.return_value.getresponse.return_value.__enter__.return_value
            response.status = 302
            with self.assertRaisesRegex(r.Skip, "HTTP 302"):
                r.fetch(ROOT, "page")
            cls.return_value.request.assert_called_once_with(
                "GET", "/", headers={"User-Agent": "ToneResearch/1.0", "Connection": "close"})
            response.status = 200
            response.headers.get_content_type.return_value = "text/html"
            response.getheader.side_effect = lambda key, default=None: default
            response.read.return_value = b"a" * (r.CAP + 1)
            with self.assertRaisesRegex(r.Skip, "oversize"):
                r.fetch(ROOT, "page")
            response.read.assert_called_once_with(r.CAP + 1)
            response.status = 404
            self.assertEqual(r.fetch(ROOT + "robots.txt", "robots"), ("", "absent"))

    def test_robots_and_brand_evidence(self):
        pages = {
            "robots.txt": "User-agent: *\nCrawl-delay: 2\nDisallow: /brand/*/hide$\nDisallow: /hidden.css",
            "": """
                <title>Test &amp; Co.</title><meta name="description" content="A field guide">
                <h1>Our <b>first</b> story</h1>
                <style>.hero { color:#0ab; font-family: Arial, sans-serif; }</style>
                <a href="/brand/press/hide">Press</a><a href="/about">About</a>
                <a href="https://other.org/brand">Offsite</a><a href="/about?q=0">Query</a>
                <link rel="stylesheet" href="/hidden.css"><link rel="stylesheet" href="/main.css">
                <script>fetch('https://other.org/')</script>
                <img src="https://other.org/photo.png"><img src="/photo.png" alt="Coast">
            """,
            "about": '<h2 style="color:#FFF">Mission</h2><a href="/about">Loop</a>',
            "main.css": ".a {color:rgb(0,170,187);background:#00AABB} /* #BAD */"
        }
        with patch.object(r, "fetch", side_effect=lambda url, kind: (pages[url[len(ROOT):]], "read")) as fetch:
            data = r.research(ROOT)
        self.assertEqual(fetch.call_count, 4)
        self.assertEqual(sum(c.args[0] for c in self.sleep.call_args_list), 6)
        self.assertEqual([p["url"] for p in data["pages"]], [ROOT, ROOT + "about"])
        first, second = data["pages"]
        self.assertEqual(first["title"], "Test & Co.")
        self.assertEqual(first["description"], "A field guide")
        self.assertEqual(first["headings"], ["Our first story"])
        self.assertEqual(first["images"], [{"src": ROOT + "photo.png", "alt": "Coast"}])
        self.assertEqual(first["swatch_counts"], {"#00aabb": 1})
        self.assertEqual(first["font_stacks"], ["Arial, sans-serif"])
        self.assertEqual(second["swatch_counts"], {"#ffffff": 1})
        self.assertEqual(data["stylesheets"][0]["swatch_counts"], {"#00aabb": 2})
        self.assertEqual(sum(c["status"] == "robots exclusion" for c in data["coverage"]), 2)

    def test_no_access_after_unreadable_robots(self):
        with patch.object(r, "fetch", side_effect=r.Skip("HTTP 403")) as fetch:
            result = r.research(ROOT)
            self.assertEqual(result["pages"], [])
            fetch.assert_called_once_with(ROOT + "robots.txt", "robots")
        with patch.object(r, "fetch", return_value=("User-agent: *\nCrawl-delay: 45", "read")) as fetch:
            self.assertFalse(r.research(ROOT)["pages"])
            self.assertEqual(fetch.call_count, 1)

    def test_page_and_sheet_budgets(self):
        html = "".join(f'<a href="/about{i}"></a><link rel="stylesheet" href="/{i}.css">' for i in range(9))
        with patch.object(r, "fetch", side_effect=lambda url, kind: (html if kind == "page" else "", "read")):
            result = r.research(ROOT, pages=2)
        self.assertEqual(len(result["pages"]), 2)
        self.assertEqual(len(result["stylesheets"]), 4)
        self.assertEqual(len(result["coverage"]), 7)

    def test_rate_limit_halts_requests(self):
        html = '<a href="/about"></a><a href="/brand"></a><link rel="stylesheet" href="/a.css">'
        with patch.object(r, "fetch", side_effect=[("", "absent"), (html, "read"), r.Skip("HTTP 429")]) as fetch:
            result = r.research(ROOT)
            self.assertEqual(fetch.call_count, 3)
        self.assertEqual(result["coverage"][2]["status"], "HTTP 429")
        self.assertIn("stopped", result["coverage"][-1]["status"])


if __name__ == "__main__":
    unittest.main()
