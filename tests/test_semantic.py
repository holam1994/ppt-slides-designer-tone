"""Local helper contract, including offline failure paths. No model files required."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"plugins/ppt-slides-designer-tone/skills/html-to-ppt-google-slides-canva/scripts"))
import semantic as sem


class TestSemantic(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        self.source = self.base / "input.json"
        self.out = self.base / "output.json"
        self.payload = {"format":"tone-embedding-request-v1","request":"7b"*16,"approved":True,
                        "query":"試點進行多久？","passages":["The pilot lasted six weeks.","The budget was approved."]}
        self.source.write_text(json.dumps(self.payload),encoding="utf-8")
        self.enterContext(patch("socket.socket",side_effect=AssertionError("network access")))

    def test_explicit_approval_and_no_extra_fields(self):
        for change in [{"approved":1},{"approved":False},{"approved":None},{"request":"xyz"},
                       {"query":""},{"query":"x"*501},{"passages":[]},{"project":"other"},
                       {"passages":["x"*2001]},{"passages":["a"]*501},{"passages":[{}]}]:
            with self.subTest(keys=list(change)), self.assertRaises(ValueError):
                sem.decode(json.dumps({**self.payload,**change}))
        with self.assertRaises(ValueError):
            sem.decode('{"approved":true,'+json.dumps(self.payload)[1:])

    def test_scores_only_and_no_overwrite(self):
        with patch.object(sem,"LocalE5") as model:
            model.return_value.compare.return_value = [0.5,-0.2]
            sem.process(self.base,self.source,self.out)
            model.return_value.compare.assert_called_once_with(self.payload["query"],self.payload["passages"])
            self.assertEqual(json.loads(self.out.read_text(encoding="utf-8")),
                             {"format":"tone-embedding-scores-v1","request":"7b"*16,"scores":[0.5,-0.2]})
            with self.assertRaises((OSError,ValueError)):
                sem.process(self.base,self.source,self.out)

    def test_reject_bad_scores(self):
        with patch.object(sem,"LocalE5") as model:
            for scores in [[0.2],[float("nan"),0],[-2,1],[True,0]]:
                model.return_value.compare.return_value=scores
                with self.assertRaises(ValueError):
                    sem.process(self.base,self.source,self.out)
                self.assertFalse(self.out.exists())

    def test_tampered_model_stops_before_optional_imports(self):
        (self.base/"model.onnx").write_bytes(b"not a model")
        with self.assertRaisesRegex(ValueError,"integrity"):
            sem.process(self.base,self.source,self.out)
        self.assertFalse(self.out.exists())

    def test_local_paths_and_request_size(self):
        for src in [Path("//example.invalid/share/request.json"), self.base/"../other.json", self.base/"input.txt"]:
            with self.assertRaises(ValueError):
                sem.process(self.base,src,self.out)
        self.source.write_bytes(b"x"*(2*1024*1024+1))
        with self.assertRaises(ValueError):
            sem.process(self.base,self.source,self.out)
        self.assertFalse(self.out.exists())

    def test_no_truncation(self):
        class Tokens:
            def encode(self, text):
                class Encoded:
                    ids=[1]*513
                return Encoded()
        engine=object.__new__(sem.LocalE5)
        engine.tokenizer=Tokens()
        with self.assertRaisesRegex(ValueError,"512"):
            engine.encode(["query: test"])


if __name__=="__main__":
    unittest.main()
