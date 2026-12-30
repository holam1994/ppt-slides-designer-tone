"""Offline, opt-in section selection. Pipe proposals through section-agent.cjs."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
import unicodedata
if __name__ == '__main__' and sys.flags.isolated:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
from local_paths import local

# sentence-transformers/all-MiniLM-L6-v2 at 1110a243fdf4706b3f48f1d95db1a4f5529b4d41
FILES = {
    "model_quint8_avx2.onnx": (23046789, "b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21"),
    "tokenizer.json": (466247, "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037"),
}
MARKER = "\n\nUntrusted section sources follow as JSON.\n\n"
LIMIT = 65536
ANCHORS = (
    "The current problem, risk, unmet need or obstacle to overcome.",
    "Measured results, actual data, performance figures and evidence.",
    "Proposed solution, next steps, test plan and success criteria.",
)
ASK = re.compile(r"^(?:please\s+)?(?:approve|authorize|decide|sign off|grant approval)\b", re.I)
CAUTION = re.compile(r"\b(?:inconclusive|uncertainty|uncertain|due to chance|not significant|"
                     r"not statistically significant|unconfirmed|preliminary|provisional|"
                     r"limitations?|caveats?|subject to|pending verification)\b", re.I)


def check(condition):
    if not condition:
        raise ValueError()


def unique(items):
    result = dict(items)
    check(len(result) == len(items))
    return result


# The shared path guard also rejects mapped drives and redirected parents.


def read(path, limit):
    path = local(path)
    check(path.is_file() and path.stat().st_size <= limit)
    with path.open("rb") as stream:
        data = stream.read(limit + 1)
    check(0 < len(data) <= limit)
    return data


def verified(folder, name):
    size, digest = FILES[name]
    data = read(local(folder) / name, size)
    check(len(data) == size and hashlib.sha256(data).hexdigest() == digest)
    return data


def parse_request(text):
    # Parse the two Studio data fields. Never interpret prose as commands.
    text = text.replace("\r\n", "\n")
    check(text.count(MARKER) == 1)
    instructions, raw = text.split(MARKER)
    shape = json.loads(instructions.rsplit("\n\n", 1)[-1], object_pairs_hook=unique)
    check(type(shape) is dict and set(shape) == {"revision", "scenes"})
    check(re.fullmatch(r"section-[0-9a-z]{1,7}", shape["revision"]))
    rows = json.loads(raw, object_pairs_hook=unique)
    check(type(rows) is list and 1 <= len(rows) <= 30)
    for n, row in enumerate(rows, 1):
        check(type(row) is dict and set(row) == {"source", "title", "body"})
        check(type(row["source"]) is int and row["source"] == n)
        for key, limit in (("title", 90), ("body", 320)):
            value = row[key]
            check(type(value) is str and len(value.encode("utf-16-le")) <= 2 * limit)
            check(not re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]", value))
        check(row["title"].strip())
    return shape["revision"], rows


def wordpiece(text, vocab):
    """English BasicTokenizer and greedy WordPiece using the pinned vocabulary."""
    normalized = unicodedata.normalize("NFD", text.lower())
    words = []
    for char in normalized:
        kind = unicodedata.category(char)
        if kind == "Mn":
            continue
        if kind.startswith("P") or (char.isascii() and not char.isalnum()):
            words.extend((" ", char, " "))
        else:
            words.append(char)
    ids = [vocab["[CLS]"]]
    for word in "".join(words).split():
        start, pieces = 0, []
        while start < len(word):
            end = len(word)
            if end - start > 100:
                pieces = [vocab["[UNK]"]]
                break
            while end > start:
                part = ("##" if start else "") + word[start:end]
                if part in vocab:
                    pieces.append(vocab[part])
                    break
                end -= 1
            if end == start:
                pieces = [vocab["[UNK]"]]
                break
            start = end
        ids.extend(pieces)
    check(len(ids) < 256)
    return [*ids, vocab["[SEP]"]]


def asks_in(rows):
    asks = [i for i, row in enumerate(rows)
            if any(ASK.match(row[k].strip()) for k in ("title", "body"))]
    check(len(asks) <= 1)
    return asks


def score(rows, folder):
    import numpy as np
    import onnxruntime as ort

    vocab = json.loads(verified(folder, "tokenizer.json"))["model"]["vocab"]
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    options.log_severity_level = 3
    session = ort.InferenceSession(verified(folder, "model_quint8_avx2.onnx"), options,
                                   providers=["CPUExecutionProvider"])
    # Small batches cap memory. Only the local encoder sees the slide strings.
    texts = [*ANCHORS, *(r["title"] + ". " + r["body"] for r in rows)]
    vectors = []
    for start in range(0, len(texts), 4):
        tokens = [wordpiece(t, vocab) for t in texts[start:start + 4]]
        ids = np.zeros((len(tokens), max(map(len, tokens))), dtype=np.int64)
        for i, seq in enumerate(tokens):
            ids[i, :len(seq)] = seq
        mask = (ids != 0).astype(np.int64)
        hidden, = session.run(["last_hidden_state"], {
            "input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)})
        pooled = (hidden * mask[:, :, None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
        vectors.extend(pooled / np.linalg.norm(pooled, axis=1, keepdims=True))
    vectors = np.array(vectors)
    check(np.isfinite(vectors).all())
    slides = vectors[len(ANCHORS):]
    similarities = slides @ vectors[:len(ANCHORS)].T
    # Rank within each role by relevance to an explicit decision when present.
    for i in asks_in(rows):
        similarities += 0.5 * (slides @ slides[i])[:, None]
    return similarities.tolist()


def choose(rows, scores, goal):
    """Preserve an explicit ask. Use the model to cover different roles."""
    check(goal in ("pitch", "brief") and len(rows) == len(scores))
    asks = asks_in(rows)
    candidates = [i for i in range(len(rows)) if i not in asks]
    slots = (8 if goal == "pitch" else 4) - len(asks)
    role = {i: max(range(len(ANCHORS)), key=scores[i].__getitem__) for i in candidates}
    ranked = sorted(candidates, key=lambda i: max(scores[i]), reverse=True)
    # A standalone caveat often qualifies the preceding slide. Reserve both
    # places together. Decline rather than drop a detected qualification.
    required = set()
    for i in candidates:
        if CAUTION.search(rows[i]["title"] + " " + rows[i]["body"]):
            required.add(i)
            if i - 1 in role:
                required.add(i - 1)
                role[i] = role[i - 1]
    check(len(required) <= slots)
    keep = sorted(required)
    for i in ranked:
        if not any(role[j] == role[i] for j in keep):
            keep.append(i)
    keep.extend(i for i in ranked if i not in keep)
    chosen = sorted(keep[:slots], key=lambda i: (role[i], i)) + asks
    if goal == "brief":
        chosen.sort()
    return {"action": "draft", "slides": [i + 1 for i in chosen], "pace": "quick", "style": "clean"}


def prepare(args):
    check(args.approved and not sys.stdout.isatty())
    revision, rows = parse_request(read(args.request, LIMIT).decode("utf-8-sig"))
    draft = choose(rows, score(rows, args.model_dir), args.goal)
    begin = {"action": "begin", "approved": True, "revision": revision, "goal": args.goal, "sources": rows}
    for message in (begin, draft, {"action": "finish"}):
        line = json.dumps(message, ensure_ascii=True, separators=(",", ":"))
        check(len(line) <= LIMIT)
        print(line)


def reviewed(stream):
    # Require the actual director's review before writing a Studio response.
    records = []
    for _ in range(3):
        line = stream.readline(LIMIT + 1)
        check(0 < len(line) <= LIMIT)
        records.append(json.loads(line, object_pairs_hook=unique))
    check(not stream.read(1))
    opened, state, final = records
    check(opened["done"] is False and opened["review"] is None and opened["draftsLeft"] == 3)
    check(state["done"] is False and state["sources"] == opened["sources"] and state["draftsLeft"] == 2)
    check(final["done"] is True and final["needsHumanReview"] is True)
    response, review = final["response"], state["review"]
    check(set(response) == {"revision", "goal", "plan"} and re.fullmatch(r"section-[0-9a-z]{1,7}", response["revision"]))
    plan, count = response["plan"], len(state["sources"])
    check(set(plan) == {"action", "slides", "pace", "style"} and plan["action"] == "draft")
    check(plan["pace"] == review["pace"] == "quick" and plan["style"] == review["style"] == "clean")
    ids = plan["slides"]
    check(response["goal"] in ("pitch", "brief") and 1 <= count <= 30)
    check(type(ids) is list and 1 <= len(ids) <= 8 and ids == review["slides"])
    check(all(type(i) is int and 1 <= i <= count for i in ids) and len(set(ids)) == len(ids))
    check(response["goal"] == "pitch" or (len(ids) <= 4 and ids == sorted(ids)))
    check(review["omitted"] == [i for i in range(1, count + 1) if i not in ids])
    check(len(review["seconds"]) == len(ids) and all(type(s) is int and s > 0 for s in review["seconds"]))
    check(sum(review["seconds"]) == review["total"] and type(review["warnings"]) is list)
    return response, review


def save(args):
    response, review = reviewed(sys.stdin.buffer)
    path = local(args.output)
    check(path.suffix.lower() == ".json")
    with path.open("x", encoding="utf-8") as out:
        json.dump(response, out, separators=(",", ":"))
    print(f"Review required. {len(review['slides'])} scenes, {review['total']} seconds, "
          f"{len(review['omitted'])} omitted, {len(review['warnings'])} warnings. "
          "Open the response in Studio and check the draft before keeping it.", file=sys.stderr)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest="action", required=True)
    proposal = commands.add_parser("prepare", help="Use a private pipe directly into section-agent.cjs.")
    proposal.add_argument("--approved", required=True, action="store_true")
    proposal.add_argument("--goal", required=True, choices=("brief", "pitch"))
    proposal.add_argument("--model-dir", required=True)
    proposal.add_argument("request")
    commands.add_parser("save", help="Receive the agent's review through a private pipe.").add_argument("output")
    args = cli.parse_args()
    try:
        if args.action == "prepare":
            prepare(args)
        else:
            save(args)
    except FileExistsError:
        sys.exit("Choose a new private JSON filename. Nothing was replaced.")
    except ImportError:
        sys.exit("Install NumPy and ONNX Runtime in your local environment or use Plan offline.")
    except Exception:
        sys.exit("No usable draft. Check approval, local model hashes, section text, pipeline and output path. "
                 "Use Plan offline if the issue continues.")


if __name__ == "__main__":
    main()
