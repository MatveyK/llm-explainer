# Browser model comparison

Run the benchmark with Node 22.18 or newer, Chromium, and the dependencies installed by `npm ci`. Inference uses the app’s worker, tokenizer, template, logits processing and WASM backend. The experiment controls are available to developers.

## Run the comparison

Start Vite in one terminal.

```sh
npm run dev -- --host 127.0.0.1 --port 5182 --strictPort
```

In a second terminal, stage the model files and run one browser at a time. The downloader pins the revisions used in this comparison. Each model is several hundred megabytes or more. Pass only the names needed for the experiment.

```sh
node benchmarks/fetch-models.mjs base baseQ4 qwen06 instruct instructQ4 liquidCpu baseline
node benchmarks/runner.mjs instructQ4 wheel
node benchmarks/runner.mjs base wheel
node benchmarks/runner.mjs baseline author --strategies current
node benchmarks/runner.mjs instruct author --cases 0,3 --repeats 1
node benchmarks/runner.mjs liquidCpu author --cases 0,3 --repeats 1
```

The wheel corpus contains three presets and ten additional phrases per language. Each sequence follows the highest-probability displayed token up to three times, stopping at the end of text. The instructQ4 wheel uses the same model instruction as the lesson. Use a fresh results directory for comparisons against the earlier corpus that included the hidden capital examples. The author corpus contains three starter questions and six unfamiliar prompts per language. The full author run uses four contexts, three independent samples and the existing decoding settings. For a finalist, set `--strategies` to its context and rerun with `--decoding greedy` and `--decoding low`. Greedy generation is deterministic, so one pass per prompt suffices for quality. The low setting samples at temperature 0.35. Use `--locales fr` or `--cases 0,2,3` for a shorter screen.

The runner launches an isolated headless Chromium profile with GPU disabled. Set `CHROMIUM` for a different executable, or `BENCH_ORIGIN` for another Vite address. It logs raw outputs incrementally, including load time, request time and the sum of sampled resident memory across the browser process tree. Shared pages can be counted more than once. Offline startup uses files staged on local disk. The download manifest separately records the time to fetch the model assets from the Hub.

By default, results are under `.cache/demo-benchmark/MODEL/REVISION`. Set `BENCH_RESULTS` to a fresh directory for a new hardware/software configuration. Completed samples in that directory are reused when resuming the same experiment.

## Review the outputs

```sh
node benchmarks/review.mjs prepare
node benchmarks/review.mjs summary
node benchmarks/review.mjs export comparison.jsonl
```

After running `prepare`, grade the shuffled `grades.jsonl` in the results directory, then run `summary` and `export`. Each row has a stable code. The sheet omits model, prompt strategy, decoding settings and timings. Give the wheel a score from 0 to 5 for the number of choices that can naturally extend the phrase in its language and context. Count plausible word fragments. A broken continuation after three clicks can score zero.

Score author replies on three scales from 0 to 2. For voice, award 1 for a theatrical turn or a fitting image, and 2 for a recognizable author-inspired voice sustained in the reply. For fluency, award 1 for understandable but awkward language and 2 for natural prose. For relevance, award 1 for a partial response and 2 for a direct response that respects the supplied facts. Mark `copied` for an echoed example and `wrongLanguage` for an answer in another language. Review the repeated three-word openings alongside the raw replies. French voice takes priority among otherwise usable replies.

## Test the lesson on target hardware

On page opening, the lesson prepares the wheel, tokenizer, embeddings and current language’s attention model in sequence, then caches the author files. When the Training chapter enters the viewport, the author session initializes as soon as its files are available. Using the wheel again switches the resident session back to prediction. To measure first-visit downloads and second-visit cache reuse, use remote model IDs and reopen the lesson in the same browser profile. Staged local models already have their files on disk.

To preview the current four-bit instruction-tuned wheel and the Liquid author model with the short French brief, start the development app with their benchmark keys.

```sh
VITE_PREDICTION_MODEL=instructQ4 VITE_AUTHOR_MODEL=liquidCpu VITE_FORCE_CPU=1 VITE_AUTHOR_FR_STRATEGY=brief npm run dev
```

With the development lesson open on the benchmark port, run `node benchmarks/runner.mjs instructQ4 wheel-check`. The browser checks the ranked list after selecting the capital preset, typing it, adding a trailing space, changing the country, switching languages and choosing a token. It compares both the displayed tokens and their probabilities for the two entry paths.

A development server can also use staged models through `VITE_PREDICTION_MODEL` and `VITE_AUTHOR_MODEL`. Set each value to its origin-relative `/.cache/demo-benchmark/MODEL/REVISION` directory and set `VITE_FORCE_CPU=1`. For the author preview, set `VITE_AUTHOR_FR_STRATEGY` and `VITE_AUTHOR_EN_STRATEGY` to `current`, `brief`, `two-examples` or `matched-example`. The corresponding `VITE_AUTHOR_FR_DECODING` and `VITE_AUTHOR_EN_DECODING` accept `current`, `low` or `greedy`.

Start Vite with those variables and run `node benchmarks/runner.mjs MODEL lesson`, using the author model key as MODEL. This opens the complete lesson, switches demos, stops generation, changes language and measures a cold and a warm reply from click to visible text. The isolated worker trials time receipt of the first displayable text. The lesson check observes the rendered reply. Use the full corpus and an 8 GB CPU-only machine for release acceptance. The warm 90th-percentile budgets are 5 seconds for the wheel, 10 seconds to first visible text, and 40 seconds for a complete reply.
