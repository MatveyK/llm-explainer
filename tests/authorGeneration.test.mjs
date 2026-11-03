import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AUTHOR_GENERATION_OPTIONS,
  buildAuthorMessages,
  createAuthorGenerator,
  filterAuthorReply,
  getAuthorContext,
  validateAuthorInputLength,
} from '../src/lib/authorGeneration.ts'
import { createInferenceQueue } from '../src/lib/inferenceQueue.ts'
// Exercise the real streaming classes without importing ONNX's native Node
// backend; this app and its model run in the browser.
import { TextStreamer } from '../node_modules/@huggingface/transformers/src/generation/streamers.js'
import { InterruptableStoppingCriteria, StoppingCriteriaList } from '../node_modules/@huggingface/transformers/src/generation/stopping_criteria.js'

function fixture({ length = 300, generate, loadTokenizer } = {}) {
  const calls = { tokenizer: 0, model: 0, generation: 0, input: '' }
  const tokenizer = {
    all_special_ids: [],
    apply_chat_template(messages, options) {
      assert.deepEqual(options, { tokenize: false, add_generation_prompt: true, enable_thinking: false })
      return messages.map(({ role, content }) => `<|im_start|>${role}\n${content}<|im_end|>\n`).join('') + '<|im_start|>assistant\n<think>\n\n</think>\n\n'
    },
    _call(text, options) {
      calls.input = text
      assert.equal(options.add_special_tokens, false)
      assert.equal(options.truncation, false)
      return { input_ids: { dims: [1, length] } }
    },
    decode(tokens) { return tokens.map((token) => String.fromCodePoint(Number(token))).join('') },
  }
  const model = {
    async generate(options) {
      calls.generation += 1
      assert.equal(options.temperature, 0.7)
      assert.equal(options.top_p, 0.9)
      assert.equal(options.max_new_tokens, 128)
      await generate?.(options)
    },
  }
  const services = {
    loadTokenizer: async () => { calls.tokenizer += 1; return loadTokenizer ? loadTokenizer(tokenizer) : tokenizer },
    loadResources: async () => { calls.model += 1; return { tokenizer, model } },
    runExclusive: createInferenceQueue(),
    loadStreaming: async () => ({ TextStreamer, InterruptableStoppingCriteria, StoppingCriteriaList }),
  }
  return { calls, services, generate: createAuthorGenerator(services) }
}

function send(streamer, text) {
  for (const character of text) streamer.put([[BigInt(character.codePointAt(0))]])
}

function request(overrides = {}) {
  return { locale: 'fr', prompt: 'Pourquoi apprendre ?', signal: new AbortController().signal, onText() {}, ...overrides }
}

for (const locale of ['fr', 'en']) {
  test(`${locale}: visible context matches the instruction and examples in a fresh chat`, () => {
    const question = 'A new question?'
    const messages = buildAuthorMessages(locale, `  ${question}  `)
    assert.deepEqual(messages.map(({ role }) => role), ['system', 'user', 'assistant', 'user', 'assistant', 'user', 'assistant', 'user'])
    assert.deepEqual(messages.at(-1), { role: 'user', content: question })
    const context = getAuthorContext(locale)
    assert.ok(context.startsWith(messages[0].content))
    for (const message of messages.slice(0, -1)) assert.ok(context.includes(message.content))
    assert.equal(context.includes(question), false)
    assert.equal(context.includes(locale === 'fr' ? 'Shakespeare' : 'Molière'), false)
    assert.equal(buildAuthorMessages(locale, 'Another question').some(({ content }) => content.includes(question)), false)
    messages[0].content = 'Changed by a caller'
    assert.ok(getAuthorContext(locale).startsWith(buildAuthorMessages(locale, 'Fresh')[0].content))
  })
}

test('input budget includes the non-thinking prefix, examples and question; oversized and empty requests never reach inference', async () => {
  assert.doesNotThrow(() => validateAuthorInputLength(1024))
  assert.throws(() => validateAuthorInputLength(1025), /prompt-too-long/)
  const empty = fixture()
  await assert.rejects(empty.generate(request({ prompt: ' \n ' })), /empty-prompt/)
  assert.equal(empty.calls.tokenizer, 0)
  const large = fixture({ length: 1025 })
  await assert.rejects(large.generate(request()), /prompt-too-long/)
  assert.equal(large.calls.model, 0)
  assert.equal(large.calls.generation, 0)
  for (const message of buildAuthorMessages('fr', request().prompt)) assert.ok(large.calls.input.includes(message.content))
  assert.ok(large.calls.input.startsWith('<|im_start|>system\n'))
  assert.ok(large.calls.input.endsWith('<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n'))
})

test('dialogue markers split at every character boundary are withheld and terminate the answer', () => {
  for (const marker of ['\nQuestion :', '\nQuestion:', '\nMolière :', '\nShakespeare:']) {
    for (let i = 1; i < marker.length; i += 1) {
      assert.deepEqual(filterAuthorReply(`Bonjour !${marker.slice(0, i)}`), { text: 'Bonjour !', done: false })
    }
    assert.deepEqual(filterAuthorReply(`Bonjour !${marker} Another question`), { text: 'Bonjour !', done: true })
  }
  assert.deepEqual(filterAuthorReply('Question: another question'), { text: '', done: true })
  assert.equal(filterAuthorReply('Thy friend\nReturns.').text, 'Thy friend\nReturns.')
  assert.equal(filterAuthorReply('Thy friend\nQ', true).text, 'Thy friend\nQ')
  assert.equal(filterAuthorReply('Bon\uFFFD').text, 'Bon')
})

test('streaming omits the input, stops at the next dialogue, and returns only the reply', async () => {
  const updates = []
  const stages = []
  const f = fixture({ generate({ streamer, stopping_criteria }) {
    streamer.put([[9999n]]) // prompt batch must not be decoded
    send(streamer, 'Parbleu ! Lisez donc.\nQuestion :')
    assert.equal(stopping_criteria([[1n]])[0], true)
    streamer.end()
  } })
  const result = await f.generate(request({ onText: (text) => updates.push(text), onStage: (stage) => stages.push(stage) }))
  assert.equal(result, 'Parbleu ! Lisez donc.')
  assert.equal(updates.at(-1), result)
  assert.ok(updates.length > 1)
  assert.ok(updates.every((text) => !text.includes('Question') && !text.includes(String.fromCodePoint(9999))))
  assert.deepEqual(stages, ['loading', 'waiting', 'generating'])
  assert.deepEqual(AUTHOR_GENERATION_OPTIONS, { do_sample: true, temperature: 0.7, top_p: 0.9, max_new_tokens: 128, return_dict_in_generate: false })
})

test('cancellation during shared loading prevents all later model use and callbacks', async () => {
  const gate = Promise.withResolvers()
  const controller = new AbortController()
  const f = fixture({ async loadTokenizer(tokenizer) { await gate.promise; return tokenizer } })
  const pending = f.generate(request({ signal: controller.signal, onText() { assert.fail('stale text') } }))
  const cancelled = assert.rejects(pending, { name: 'AbortError' })
  controller.abort()
  gate.resolve()
  await cancelled
  assert.equal(f.calls.model, 0)
  assert.equal(f.calls.generation, 0)
})

test('a cancelled queued generation is skipped, allowing the next prediction to run', async () => {
  const f = fixture()
  const gate = Promise.withResolvers()
  const active = f.services.runExclusive(() => gate.promise)
  const controller = new AbortController()
  const waiting = Promise.withResolvers()
  const pending = f.generate(request({ signal: controller.signal, onStage(stage) { if (stage === 'waiting') waiting.resolve() } }))
  const cancelled = assert.rejects(pending, { name: 'AbortError' })
  await waiting.promise
  controller.abort()
  gate.resolve()
  await active
  await cancelled
  assert.equal(f.calls.generation, 0)
  assert.equal(await f.services.runExclusive(async () => 'prediction'), 'prediction')
})

test('stopping an active request suppresses stale tokens and completion after a new request starts', async () => {
  const entered = Promise.withResolvers()
  const finish = Promise.withResolvers()
  const controller = new AbortController()
  const oldUpdates = []
  const newUpdates = []
  let generation = 0
  const f = fixture({ async generate({ streamer, stopping_criteria }) {
    generation += 1
    streamer.put([[9999n]])
    if (generation === 1) {
      send(streamer, 'Bonjour')
      entered.resolve()
      await finish.promise
      assert.equal(stopping_criteria([[1n]])[0], true)
      send(streamer, ' stale reply')
    } else send(streamer, 'Good morrow!')
    streamer.end()
  } })
  const old = f.generate(request({ signal: controller.signal, onText: (text) => oldUpdates.push(text) }))
  const cancelled = assert.rejects(old, { name: 'AbortError' })
  await entered.promise
  controller.abort()
  const current = f.generate(request({ locale: 'en', prompt: 'Greet me', onText: (text) => newUpdates.push(text) }))
  finish.resolve()
  await cancelled
  assert.equal(await current, 'Good morrow!')
  assert.equal(oldUpdates.at(-1), 'Bonjour')
  assert.equal(newUpdates.at(-1), 'Good morrow!')
})

test('download failure and empty generation remain retryable', async () => {
  let attempts = 0
  const f = fixture({
    loadTokenizer(tokenizer) { if (++attempts === 1) throw new Error('offline'); return tokenizer },
    generate({ streamer }) { streamer.put([[1n]]); streamer.end() },
  })
  await assert.rejects(f.generate(request()), /load-failed/)
  await assert.rejects(f.generate(request()), /empty-reply/)
  assert.equal(f.calls.generation, 1)
  assert.equal(await f.services.runExclusive(async () => 'prediction'), 'prediction')
})

test('generation metrics count new tokens and separate first-token delay from decoding', async () => {
  let metrics
  const f = fixture({ async generate({ streamer }) {
    streamer.put([[9999n]])
    await new Promise(resolve => setTimeout(resolve, 5))
    send(streamer, 'A')
    await new Promise(resolve => setTimeout(resolve, 5))
    send(streamer, 'B')
    streamer.end()
  } })
  assert.equal(await f.generate(request({ onMetrics: value => { metrics = value } })), 'AB')
  assert.equal(metrics.inputTokens, 300)
  assert.equal(metrics.generatedTokens, 2)
  assert.ok(metrics.firstTokenMs > 0)
  assert.ok(metrics.totalMs > metrics.firstTokenMs)
  assert.ok(metrics.tokensPerSecond > 0)
})
