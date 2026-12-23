"""Opt-in local E5 scoring for one approved Studio section. Never downloads a model."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import sys

# intfloat/multilingual-e5-small, revision 614241f622f53c4eeff9890bdc4f31cfecc418b3, onnx/
MODEL = "ca456c06b3a9505ddfd9131408916dd79290368331e7d76bb621f1cba6bc8665"
TOKENIZER = "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39"
LIMIT = 2 * 1024 * 1024


def require(condition, error="Invalid request. Export a fresh approved section from Studio."):
    if not condition:
        raise ValueError(error)


def unique(pairs):
    obj = dict(pairs)
    require(len(pairs) == len(obj))
    return obj


def decode(text):
    data = json.loads(text, object_pairs_hook=unique)
    require(type(data) is dict and set(data) == {"format", "request", "query", "approved", "passages"})
    require(data["approved"] is True and data["format"] == "tone-embedding-request-v1")
    require(type(data["request"]) is str and re.fullmatch("[0-9a-f]{32}", data["request"]))
    require(type(data["passages"]) is list and 1 <= len(data["passages"]) <= 500)
    for i, value in enumerate([data["query"], *data["passages"]]):
        require(type(value) is str and value.strip() and len(value) <= (2000 if i else 500))
        require(not re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff\u202a-\u202e\u2066-\u2069]", value))
    return data


def local(p):
    p = Path(p)
    require(not str(p).startswith(("//", "\\\\")) and ".." not in p.parts and
            ":" not in str(p)[len(p.drive):], "Use a local path.")
    p = p.absolute()
    for part in reversed([p, *p.parents]):
        require(not part.is_symlink() and not getattr(part, "is_junction", lambda: False)(),
                "Choose a local folder without links.")
    return p


def verified(path, expected, limit):
    path = local(path)
    require(path.is_file() and 0 < path.stat().st_size <= limit, "Missing or oversized model file.")
    with path.open("rb") as f:
        blob = f.read(limit + 1)
    require(hashlib.sha256(blob).hexdigest() == expected, "Model integrity check failed.")
    return blob


class LocalE5:
    def __init__(self, folder):
        weights = verified(folder / "model.onnx", MODEL, 480_000_000)
        config = verified(folder / "tokenizer.json", TOKENIZER, 18_000_000)
        import numpy as np
        import onnxruntime as ort
        from tokenizers import Tokenizer
        ort.disable_telemetry_events()
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        options.inter_op_num_threads = 1
        options.log_severity_level = 3
        self.np = np
        self.tokenizer = Tokenizer.from_str(config.decode("utf-8"))
        self.tokenizer.no_padding()
        self.tokenizer.no_truncation()
        self.model = ort.InferenceSession(weights, sess_options=options, providers=["CPUExecutionProvider"])
        self.inputs = {x.name for x in self.model.get_inputs()}
        require({"input_ids", "attention_mask"} <= self.inputs <= {"input_ids", "attention_mask", "token_type_ids"})

    def encode(self, texts):
        tokens = [self.tokenizer.encode(t).ids for t in texts]
        require(all(0 < len(t) <= 512 for t in tokens),
                "A passage or question exceeds 512 tokens. Shorten it without dropping qualifiers.")
        np = self.np
        result = []
        for start in range(0, len(tokens), 8):
            batch = tokens[start:start+8]
            width = max(map(len, batch))
            shape = (len(batch), width)
            ids = np.full(shape, self.tokenizer.token_to_id("<pad>"), dtype=np.int64)
            mask = np.zeros(shape, dtype=np.int64)
            for row, values in enumerate(batch):
                ids[row, :len(values)] = values
                mask[row, :len(values)] = 1
            feed = {"input_ids": ids, "attention_mask": mask}
            if "token_type_ids" in self.inputs:
                feed["token_type_ids"] = np.zeros_like(ids)
            hidden = self.model.run(None, feed)[0]
            require(hidden.shape == (*shape,384), "Unexpected embedding shape.")
            pooled = (hidden * mask[...,None]).sum(axis=1) / mask.sum(axis=1,keepdims=True)
            norm = np.linalg.norm(pooled,axis=1,keepdims=True)
            require(np.all(np.isfinite(norm) & (norm > 0)))
            result.append(pooled / norm)
        return np.concatenate(result)

    def compare(self, query, passages):
        vectors = self.encode(["query: "+query] + ["passage: "+x for x in passages])
        return self.np.clip(vectors[1:] @ vectors[0], -1, 1).round(7).tolist()


def process(folder, source, output):
    source, output, folder = local(source), local(output), local(folder)
    require(source.suffix.lower() == output.suffix.lower() == ".json" and source.is_file())
    require(not output.exists() and output.parent.is_dir(), "Use a new local JSON output filename.")
    with source.open("rb") as f:
        raw = f.read(LIMIT + 1)
    require(len(raw) <= LIMIT)
    data = decode(raw.decode("utf-8-sig"))
    values = LocalE5(folder).compare(data["query"], data["passages"])
    require(len(values) == len(data["passages"]) and
            all(type(v) in (float, int) and math.isfinite(v) and -1 <= v <= 1 for v in values))
    out = {"format":"tone-embedding-scores-v1", "request":data["request"], "scores":values}
    with output.open("x", encoding="utf-8") as handle:
        json.dump(out, handle, allow_nan=False, separators=(",",":"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ["--model-dir","--request","--output"]:
        parser.add_argument(flag, type=Path, required=True)
    args = parser.parse_args()
    try:
        process(args.model_dir, args.request, args.output)
    except ImportError:
        print("Local dependencies unavailable. Use built-in search or check the offline setup.", file=sys.stderr)
        return 2
    except Exception as error:
        # Avoid printing user text, local paths or model diagnostics.
        if type(error) is ValueError and str(error) in {
            "Model integrity check failed.", "Missing or oversized model file.",
            "Use a new local JSON output filename.",
            "A passage or question exceeds 512 tokens. Shorten it without dropping qualifiers."
        }:
            print(str(error), file=sys.stderr)
        else:
            print("Local scoring stopped. Check the approved input, paths and model. Built-in search remains available.", file=sys.stderr)
        return 1
    print("Local scores ready. Import the score file in the same section and check the source.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
