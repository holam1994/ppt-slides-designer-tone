# Plan one English section with a local AI model

**Optional command-line feature.** Use this when Studio’s browser model is unavailable and you want AI to select existing slides. MiniLM scores the slides on your CPU. Studio previews their original words and timing for approval. For the simplest route, **Animate section → Plan with assistant → Plan offline** already works without downloads.

## One-time setup

Use a trusted local environment with Python 3.12, NumPy, ONNX Runtime for CPU and Node.js 22 or later. The tested versions were NumPy 2.5.5, ONNX Runtime 1.32.0 and Node.js 24.14.1 on Windows x64. In a fresh Python virtual environment, you can install the two Python packages with `python -m pip install --only-binary=:all: numpy==2.5.5 onnxruntime==1.32.0`. If compatible wheels are unavailable, use **Plan offline**.

Download these two public files to a private local folder named `mini-model`, outside the plugin and outside synced storage. Both come from [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) under Apache 2.0, pinned at revision `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`. Keep both filenames unchanged. The helper checks byte lengths and SHA-256 digests before use.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| [model_quint8_avx2.onnx](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41/onnx/model_quint8_avx2.onnx) | 23,046,789 | `b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21` |
| [tokenizer.json](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41/tokenizer.json) | 466,247 | `be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037` |

The package and model hosts see ordinary download requests, including your network address. They receive no slide material from these setup steps. No login, paid inference, account key, model repository code or project-funded service is needed. Planning works offline after setup.

## Choose a draft and review it

1. In Studio, open **Animate section → Use my AI assistant → Download request**. Check the downloaded `story-request.txt` before approving local processing. It contains every title and caption in this section. Keep it private.
2. Use **pitch** for up to eight scenes ordered around the problem, evidence, plan and explicit request. Use **brief** for up to four scenes in source order. For a walkthrough, use Studio’s offline option to retain the original steps.
3. Run this single command from the installed skill folder with your Python environment active. Replace the three quoted example paths with local paths. Use a fresh output filename. The helper refuses to overwrite a file.

```sh
python -I -B scripts/local_section.py prepare --approved --goal pitch --model-dir "/private/mini-model" "/private/story-request.txt" | node scripts/section-agent.cjs | python -I -B scripts/local_section.py save "/private/plan.json"
```

4. Select **Open assistant response** in the same section and open `plan.json`. Check the chosen order, omitted slides, conditions, numbers, timing and warnings. **Use draft** applies it to the editor. **Keep storyboard** saves the result to the open project. Editing a slide can invalidate the response.

**Privacy.** Run the entire pipeline together in a trusted local shell. Its intermediate stream contains the section text. Avoid cloud terminals, logging and redirection to files. The final response holds only a revision label, goal, slide numbers, pace and visual style. Downloaded requests can persist in Downloads or cloud backups. Remove private copies when no longer needed. Only pass `--approved` after checking the text. Keep the model and project files outside the repository.

## Limits and recovery

MiniLM is an English sentence encoder. The helper compares slide content with three example descriptions and uses an explicit decision as a relevance cue. Rules keep one recognized ask and try to retain an uncertainty statement with the slide before it. The model can still choose a secondary metric, miss a condition or mistake the role of a slide. It cannot establish truth, write narration or generate footage. [Studio’s section planner](section-agent.md) checks the source selection and timing. A person makes the final choice.

Use a fresh Studio request with 1–30 slides, titles of up to 90 characters and captions of up to 320. The helper declines oversized inputs, overly long token sequences, multiple recognized asks and more protected caveats than the chosen format can hold. For a failed run, check the model hashes, private paths, permissions and request. Try a pitch when a brief would drop a necessary qualification. Keep the manual editor or **Plan offline** for other languages, uncertain recommendations and complex sections. No remote fallback runs.
