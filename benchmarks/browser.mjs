import { createQwenWorkerClient } from '../src/lib/qwenWorkerClient.ts'
import { authorReplyPrefix, buildAuthorMessages } from '../src/lib/authorGeneration.ts'
import { wheelInstructions, isWheelEndToken } from '../src/lib/predictionPrompt.ts'
import { authorCases, wheelCases } from './cases.mjs'

export async function run({ modelKey, modelPath, demo, strategies, decoding, repeats, limit, locales, cases, skip, stepCount }, record) {
  const client = createQwenWorkerClient(() => new Worker(new URL('../src/lib/qwen.worker.ts', import.meta.url), { type: 'module' }), modelPath, true)
  const seen = new Set(skip)
  try {
    const start = performance.now()
    const backend = await client.load()
    if (backend.device !== 'wasm') throw Error('Expected CPU inference')
    await record({ kind: 'load', backend, cachedStartupMs: performance.now() - start })
    for (const locale of locales) {
      if (demo === 'wheel') {
        const instruction = modelKey === 'instructQ4' ? wheelInstructions[locale] : undefined
        for (const [index, prompt] of wheelCases[locale].slice(0, limit).entries()) {
          let input = prompt
          for (let step = 0; step < stepCount; step++) {
            const id = [demo, locale, index, step].join('/')
            const started = performance.now()
            const options = (await client.predict(input, 0.8, undefined, instruction)).slice(0, 5)
            if (!seen.has(id)) await record({ kind: demo, id, locale, prompt, input, instruction, step, options, elapsedMs: performance.now() - started })
            if (isWheelEndToken(options[0].token)) break
            input += options[0].token
          }
        }
      } else {
        for (const [index, prompt] of authorCases[locale].slice(0, limit).entries()) {
          if (cases && !cases.includes(index)) continue
          for (const strategy of strategies) for (let repeat = 0; repeat < repeats; repeat++) {
            const id = [demo, locale, index, strategy, decoding, repeat].join('/')
            if (seen.has(id)) continue
            let metrics, firstVisibleMs
            const started = performance.now()
            const row = { kind: demo, id, locale, prompt, strategy, decoding, repeat, messages: buildAuthorMessages(locale, prompt, strategy) }
            const prefix = authorReplyPrefix(locale, prompt, strategy)
            if (prefix) row.replyPrefix = prefix
            try {
              row.text = await client.generate({ locale, prompt, strategy, decoding, signal: new AbortController().signal,
                onText(text) {
                  if (text.trim() && firstVisibleMs === undefined) firstVisibleMs = performance.now() - started
                } }, value => { metrics = value })
            } catch (error) { row.error = String(error) }
            await record({ ...row, firstVisibleMs, elapsedMs: performance.now() - started, metrics })
          }
        }
      }
    }
  } finally { client.dispose() }
}
