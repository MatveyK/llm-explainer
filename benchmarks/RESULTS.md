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

## French author context

The French default on Qwen3-1.7B asks for a single spoken line of 8–20 words. The model continues a dialogue containing three original exchanges and the learner’s question. The context panel shows the supplied dialogue, and the reply panel streams the new line. The question appears in the user turn and again as the last cue, so both copies count toward the 1,024-token input limit.

The comparison used the same local Qwen3-1.7B q8 weights and generation settings for each context (temperature 0.7, top-k 20). Each full trial sampled the invitation, study advice, telephone and broken-cups prompts three times using the app’s generator on native CPU ONNX. Review used the project’s shuffled worksheet. A successful sample needed a complete, relevant French sentence of at most 20 words with an original comic turn.

| Context | Replies of 20 words or fewer | Median words | Successful samples |
| --- | ---: | ---: | ---: |
| Previous French default | 6/12 | 21 | 0/12 |
| Three short exchanges inside the instructions | 2/12 | 35 | 0/12 |
| Three exchanges at the start of the assistant’s reply (selected) | 11/12 | 15 | 0/12 |
| Same format with an extra acting direction for each question | 12/12 | 15.5 | 0/12 |

The extra acting directions produced short lines but no fully relevant, fluent, original answers. The selected version gave more useful definitions. Brevity was the clearest gain. All three invitation replies repeated the example about returning a compliment in the same coin. One study reply reversed the carpenter’s joke into « La chaise n’a jamais fabriqué de doute, mon ami. » All three telephone replies gave short descriptions, including « Un appareil qui vous permet de faire des appels, monsieur. » The broken-cups scene drew a restatement, an invented detail about the cat and a long unfinished story. The target of two successful replies per prompt remains open.

A separate Chromium/WASM check produced four replies of 20 words or fewer. The telephone answer was « Un appareil qui vous permet de parler, monsieur. » The study reply borrowed the chair from the carpenter example, and the broken-cups reply lost the accusation entirely. Opening the context panel and changing starters also confirmed that its example dialogue and final question match the generation input.

## CroissantLLMChat-v0.1 and French repartee

Keep Qwen as the demo default. Croissant produced an occasional theatrical turn, but none of its 12 replies met the combined target. The threshold for a browser trial was two successes out of three **on each prompt**. A success required one fluent, relevant French sentence of at most 20 words, faithful to the scene, with an original comic turn.

| Prompt | Croissant ≤20 words | Qwen ≤20 words | Croissant successes | Qwen successes |
| --- | ---: | ---: | ---: | ---: |
| Decline an invitation | 1/3 | 3/3 | 0/3 | 0/3 |
| Give study advice | 0/3 | 3/3 | 0/3 | 0/3 |
| Define a telephone | 2/3 | 3/3 | 0/3 | 0/3 |
| Answer Léon about the broken cups | 0/3 | 2/3 | 0/3 | 0/3 |
| **Total** | **3/12** | **11/12** | **0/12** | **0/12** |

The telephone prompt shows why brevity and relevance were graded separately. Croissant answered « Une invention ingénieuse pour se faire passer des lettres entre deux individus, sans les avoir en personne. » The line describes exchanging letters. Qwen answered « Un appareil qui vous permet de faire des appels, monsieur. » That conveys the function but has no punchline. Across the trial, Croissant’s median was 67.5 words and Qwen’s was 15. Croissant sometimes explained its own satire or continued into another scene. Qwen copied the same supplied compliment on all three invitation attempts. No Croissant reply was graded as copying an example’s punchline.

The experiment used the publisher’s 872,319,104-byte Q4_K_M GGUF with llama.cpp build 12651 on an Intel Mac CPU, using four threads. Request time after model load ranged from 2.42 to 6.67 seconds, with a median of 5.04 seconds. Qwen’s saved q8 native ONNX requests had a median of 14.08 seconds. These timings include different runtimes, quantizations and reply lengths. [Croissant weights](https://huggingface.co/croissantllm/CroissantLLMChat-v0.1-GGUF/tree/eb629e449909fe694e0699cad2a2f04578fddfaa)

Croissant received the same French brief, three examples and final dialogue cue as Qwen. Its published chat template placed the brief and question in the user turn. The examples and cue began the assistant turn. Each prompt had three independent seeds with temperature 0.7, top-k 20 and a 128-token ceiling. Both setups used a repetition penalty of 1.15. Croissant used llama.cpp’s 128-token repetition window, while Qwen’s generator penalized reply tokens and blocked repeated six-token sequences. Three Croissant samples reached the token ceiling. The reviewer graded all 24 replies in shuffled order with model labels hidden, although some Qwen lines were familiar from the earlier trial. The record includes the formatted prompts, settings, raw replies, individual grades and timings. [Publisher’s chat template](https://huggingface.co/croissantllm/CroissantLLMChat-v0.1) · [Trial records](./croissant-comparison.jsonl)

## French scenes that produced a punchline

**The first man to retreat.** The stage direction was « Un soldat fanfaron se dit toujours le premier au combat. » The captain asks « Et à la retraite, qui donc est le premier ? » The assistant is given only the speaker cue « LE SOLDAT. — ». Croissant supplied the entire retort. Four seeds gave « Moi ! », « C'est moi, capitaine ! », « Moi d'abord ! » and « Je suis prêt avec les armes. » The first three work because the soldier boasts about fleeing. Qwen also found the reversal in one trial with the same scene and cue. It answered « Le premier, c'est moi. » Pasting the scene and speaker cue into Qwen’s existing demo yielded three weaker replies. Two started to identify the soldier, then spoiled the line by continuing. The third answered « Le premier, monsieur, c’est le doute. »

**The physician’s permission.** For a more guided exercise, give Croissant the instruction « Au théâtre de Molière. Complétez la réplique avec un seul mot, puis un point. » and the scene « Un médecin retrouve son malade guéri sans lui. » Start the assistant’s line with « Vous voilà guéri, monsieur, et sans même me demander la ». Croissant supplied **permission** in three out of three runs. The human-written opening sets up the doctor’s indignation. The model supplies the word that makes recovery sound like insubordination.

**The lawyer’s fee.** Use the same one-word instruction with « Un avocat reçoit un client fort riche. » Start the line with « Pour vous défendre, il me faut deux choses : votre confiance et votre ». Croissant supplied **argent** in three out of three runs. Qwen’s single trial produced **énergie**, which fits the grammar and loses the joke. When these two missing-word questions were typed into the current Qwen demo, none of the six replies supplied the corresponding punchline.

These are selected results from a local CPU search. For the tailored scenes, the learner’s setup went into the user message and the speaker cue or unfinished line went at the start of the assistant’s answer. Croissant used temperature 0.7, top-k 20 and a stop at sentence punctuation or a line break, with ceilings of 48 tokens for a retort and 16 for a missing word. With the same medical scene, an earlier run without the punctuation stop found « permission ! » and continued into a rambling explanation. The repeat counts describe these specific setups. [Exact prompts and individual continuations](./french-comic-scenes.jsonl)

## Earlier author model comparison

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

