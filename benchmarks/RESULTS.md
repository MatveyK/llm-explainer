# Browser CPU model comparison

## Current prediction wheel

The default is Qwen2.5-0.5B Instruct q4 (793 MB), running the same WASM graph even when WebGPU is available. All phrases in a language use the same short model instruction. The model predicts the next token of the learner’s text as the start of its reply. France, Paris and geography examples never appear in that instruction.

The former capital preset silently prepended sentences about Italy and Germany. Manual input with identical visible text omitted both examples. The original CPU benchmark tested only the preset form. In a production-build reproduction, the old preset ranked “Paris” first at 89.04%, while manual input ranked “une” first at 28.52% and put “Paris” outside the top five. The CPU reproduction did not produce the reported “Berlin” ranking. GPU-capable browsers could previously select a different graph.

With the corrected wheel at temperature 0.8, clicking the French preset and typing “La capitale de la France est” produced the same list, with “ Paris” first at 61.51%. With a trailing space it still ranked first at 42.45%. Changing France to Germany ranked “ Berlin” first at 51.02%. The Proust and bakery continuations ranked “ heure” and “ four” first. English ranked “ Paris” first at 99.79% for both entry paths. These percentages are the model probabilities shown in the list, before rescaling the five wheel slices.

The follow-up corpus covered 26 phrases and 99 updates, following the top choice until the fourth prediction or the end of text. Warm p90 on the 16 GiB CPU machine was 3.57 seconds in French and 3.12 seconds in English. The model completed “Pour traverser la rivière, nous avons construit un pont.” It also continued “En hiver, les journées sont plus” with “longues”, a factual error. The production browser separately verified that selecting Paris appends it and that selecting the end token finishes the sentence. The 8 GB hardware check remains open. [Before-and-after predictions and full corpus output](./wheel-followup.jsonl)

## Earlier raw-model comparison

The four-bit Qwen2.5-0.5B base model gave the wheel the best French continuations and matched the English quality of Qwen3-1.7B on this corpus. With eight-bit Qwen2.5, the same French bakery prompt put a space first and omitted *four* from the wheel. With four-bit Qwen2.5, *four* was the top token and the next three selections produced “La boulangère sort le pain du four, le”.

Each model completed 104 updates at temperature 0.8. The quality columns give the mean number of natural choices among the five displayed tokens for ten unfamiliar phrases per language. Each phrase was graded twice, initially and after three successive top-token selections. The four-bit model also placed the expected continuation first on all four English and French quote and capital checks.

| CPU model | Staged assets | Cached startup | Warm wheel p90 | Peak browser RSS | French choices / 5 | English choices / 5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Qwen3-1.7B q8, baseline | 1,752 MB | 19.7 s | 2.40 s | 7.00 GiB | 3.50 | 4.55 |
| Qwen3-0.6B q8 | 627 MB | 6.0 s | 1.21 s | 3.93 GiB | 2.85 | 3.70 |
| Qwen2.5-0.5B Base q8 | 519 MB | 6.4 s | 1.35 s | 3.60 GiB | 2.45 | 3.80 |
| Qwen2.5-0.5B Base q4 | 793 MB | 8.7 s | 2.45 s | 4.37 GiB | 4.45 | 4.60 |

These are single-machine measurements from GPU-disabled Chromium 157 on an Intel i7-1068NG7 with 16 GiB RAM. Warm timings exclude the first inference after loading. The memory figure sums RSS across the isolated browser process tree once per second and can count shared pages multiple times. The four-bit base weights came from a verified local cache, so their original network download time is unavailable.

## Author generation

The screen used the invitation starter in both languages and a new French scene in which Léon breaks three cups on Tuesday and blames the cat. Each small model tried the existing instructions, a short style brief, two fixed example exchanges, and one example selected by request type. All four used the same sampling settings. The historical baseline used its original prompt and decoding. Style, fluency and relevance were graded on shuffled, model-free worksheets by one reviewer. Some samples had already been seen while debugging. The scores describe this corpus.

The community LFM2.5-350M q8 export failed to initialize in browser WASM at its quantized embedding lookup. The publisher’s alternate `model_q8.onnx` ran successfully and is the source of the Liquid results. The 637 MB measurement includes the model and tokenizer files. [Publisher’s ONNX variants](https://huggingface.co/LiquidAI/LFM2.5-350M-ONNX)

Average French scores for the two screening prompts are shown as voice / relevance, each on a 0–2 scale. Qwen3-1.7B scored 1.0 / 0.5 with its existing prompt. One baseline reply borrowed the delayed-friend example’s punchline while failing to decline the invitation.

| Context | Qwen2.5-0.5B Instruct q8 | LFM2.5-350M CPU q8 |
| --- | ---: | ---: |
| Existing rules and examples | 0.0 / 0.0 | 0.0 / 0.5 |
| Short style brief | 0.0 / 0.0 | 0.5 / 1.0 |
| Brief plus two example exchanges | 0.0 / 0.0 | 0.0 / 0.0 |
| Brief plus one matched example | 0.0 / 0.5 | 0.5 / 0.0 |

Liquid’s brief produced “Le chat est toujours immobile, comme s’il avait peur de l’interrogatoire !” on the broken-cups scene. Its existing prompt simply repeated “Léon a cassé trois tasses mardi.” The matched-example Qwen Instruct q4 diagnostic scored zero for voice on both French prompts. The wheel’s improvement with q4 did not carry over to author generation.

The Liquid finalist used the short brief on an invitation, a telephone definition and the broken-cups scene. Greedy decoding scored zero for voice on all three. At temperature 0.35, three samples per question produced three replies with a hint of theatrical voice and six with none. None sustained a recognizable Molière voice. Mean fluency was 1.67/2 and mean relevance was 0.78/2. The eight warm requests had a completion p90 of 52.4 seconds, above the 40-second budget. In particular, all three invitation samples took more than 40 seconds.

Qwen Instruct q8 with a matched example answered the broken-cups prompt in 7.9–10.5 seconds across one greedy and three lower-temperature trials. All four scored zero for voice. One reply was “La vie est belle, mais pas toujours facile.” In the English follow-up, Liquid with two examples gave a fluent telephone definition and a quip about Leon’s cat. Only the quip showed a hint of Shakespearean voice.

## Earlier full-lesson check and author decision

This earlier full-lesson measurement used the provisional Qwen2.5-0.5B Base q4 wheel. The author demo keeps Qwen3-1.7B and its existing prompt. The short brief came closest for French on Liquid, but the repeated trials missed both the voice and completion-time goals. The four context strategies remain available for developer experiments.

With that wheel, Qwen3-1.7B and the lesson’s embedding and attention resources loaded, 32 wheel updates gave warm p90 times of 2.42 seconds in English and 3.31 seconds in French. Both met the 5-second budget on the 16 GiB machine. The lesson also passed checks for Stop, changing languages during generation, switching models, and using the most recent tokens after the input exceeds the wheel’s 96-token window.

A separate production-build check in an isolated CPU-only browser used cached model files with external downloads disabled. The default wheel ranked “heure” first for “Longtemps, je me suis couché de bonne”.

The existing author still has a substantial latency cost. On the warm invitation request, English took 8.68 seconds to show text and 90.46 seconds to finish. French took 60.72 seconds to show text and 90.06 seconds to finish. These are individual observations in the rendered lesson. The corresponding targets are 10 and 40 seconds.

**Acceptance on an 8 GB CPU-only machine is outstanding.** The sum of sampled browser RSS reached 4.48 GiB during the initial wheel checks and 8.17 GiB across the full sequence including the larger author model. Shared pages can contribute to several processes’ RSS. Target-machine measurements are needed to establish memory pressure and latency during model switches.

The reviewed dataset contains 416 isolated wheel updates and 48 author replies, alongside runtime and full-lesson records. Codex graded the outputs using the published rubric. [Recorded outputs and scores](./measurements.jsonl) · [Reproduction instructions and grading rubric](./README.md)

