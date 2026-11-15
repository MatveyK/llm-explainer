import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AUTHOR_GENERATION_OPTIONS, buildAuthorMessages, createAuthorGenerator,
  filterAuthorReply, getAuthorContext, validateAuthorInputLength,
} from '../src/lib/authorGeneration.ts'
import { authorRuntimeError, createAuthorBackend } from '../src/lib/authorBackend.ts'
import { createInferenceQueue } from '../src/lib/inferenceQueue.ts'

const tick = () => new Promise(resolve => setImmediate(resolve))
const cpu = { runtime: 'wllama', modelId: 'test', quantization: 'Q4_K_M', device: 'wasm', threads: 1 }
const gpu = { ...cpu, device: 'webgpu' }
const abortError = () => new DOMException('Aborted', 'AbortError')

function send(options, text) {
  options.onData({ choices: [{ delta: { content: text } }] })
}
function finish(options, tokens = 4) {
  options.onData({ choices: [], usage: { prompt_tokens: 300, completion_tokens: tokens, total_tokens: 300 + tokens },
    timings: { predicted_n: tokens, predicted_per_second: 12.5 } })
}
function request(overrides = {}) {
  return { locale: 'fr', prompt: 'Pourquoi apprendre ?', signal: new AbortController().signal, onText() {}, ...overrides }
}
function fixture({ length = 300, generate, loadTokenizer, loadEngine } = {}) {
  const calls = { tokenizer: 0, engines: 0, generation: 0, disposed: 0, input: '', devices: [] }
  const tokenizer = {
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
  }
  const backend = createAuthorBackend(async () => {
    calls.engines += 1
    let device
    return {
      async load(forceCpu) {
        device = forceCpu ? cpu : gpu
        calls.devices.push(device.device)
        await loadEngine?.(forceCpu)
        return device
      },
      async complete(options) {
        calls.generation += 1
        assert.equal(options.temperature, 0.7)
        assert.equal(options.top_k, 20)
        assert.equal(options.max_tokens, 128)
        assert.equal(options.repeat_penalty, 1.15)
        assert.deepEqual(options.chat_template_kwargs, { enable_thinking: false })
        assert.deepEqual(options.messages.map(m => m.role), ['system', 'user'])
        if (generate) await generate(options, calls)
        else { send(options, 'Bonjour !'); finish(options) }
      },
      async dispose() { calls.disposed += 1 },
    }
  })
  const services = {
    loadTokenizer: async () => { calls.tokenizer += 1; return loadTokenizer ? loadTokenizer(tokenizer) : tokenizer },
    loadResources: backend.resource.load,
    recover: backend.recover,
    runExclusive: createInferenceQueue(),
  }
  return { calls, services, backend, generate: createAuthorGenerator(services) }
}

for (const locale of ['fr', 'en']) {
  test(`${locale}: fresh chat contains only the visible instructions and current question`, () => {
    const messages = buildAuthorMessages(locale, '  A new question?  ')
    assert.deepEqual(messages.map(({ role }) => role), ['system', 'user'])
    assert.deepEqual(messages.at(-1), { role: 'user', content: 'A new question?' })
    assert.equal(getAuthorContext(locale), messages[0].content)
    assert.equal(messages[0].content.includes(locale === 'fr' ? 'Shakespeare' : 'Molière'), false)
    assert.equal(buildAuthorMessages(locale, 'Another question').some(({ content }) => content.includes('A new question?')), false)
    messages[0].content = 'Changed'
    assert.equal(getAuthorContext(locale), buildAuthorMessages(locale, 'Fresh')[0].content)
  })
}

test('input budget includes instructions and non-thinking prefix; invalid input never reaches inference', async () => {
  assert.doesNotThrow(() => validateAuthorInputLength(1024))
  assert.throws(() => validateAuthorInputLength(1025), /prompt-too-long/)
  const empty = fixture()
  await assert.rejects(empty.generate(request({ prompt: ' \n ' })), /empty-prompt/)
  assert.equal(empty.calls.tokenizer, 0)
  const large = fixture({ length: 1025 })
  await assert.rejects(large.generate(request()), /prompt-too-long/)
  assert.equal(large.calls.engines, 0)
  assert.equal(large.calls.generation, 0)
  for (const message of buildAuthorMessages('fr', request().prompt)) assert.ok(large.calls.input.includes(message.content))
  assert.ok(large.calls.input.endsWith('<|im_start|>assistant\n<think>\n\n</think>\n\n'))
})

test('dialogue and special markers split at each boundary stay hidden', () => {
  for (const marker of ['\nQuestion :', '\nQuestion:', '\nMolière :', '\nShakespeare:', '<|im_end|>']) {
    for (let i = 1; i < marker.length; i += 1) {
      assert.deepEqual(filterAuthorReply(`Bonjour !${marker.slice(0, i)}`), { text: 'Bonjour !', done: false })
    }
    assert.deepEqual(filterAuthorReply(`Bonjour !${marker} Another question`), { text: 'Bonjour !', done: true })
  }
  assert.deepEqual(filterAuthorReply('Question: another question'), { text: '', done: true })
  assert.equal(filterAuthorReply('Thy friend\nReturns.').text, 'Thy friend\nReturns.')
  assert.equal(filterAuthorReply('Thy friend\nQ', true).text, 'Thy friend\nQ')
  assert.equal(filterAuthorReply('Bon\uFFFD').text, 'Bon')
  const reasoning = '<think>Private reasoning.</think>Bonjour !'
  for (let i = 1; i <= reasoning.length; i += 1) {
    const text = filterAuthorReply(reasoning.slice(0, i)).text
    assert.ok(!text.includes('Private') && !text.includes('<') && !text.includes('think'))
  }
  assert.equal(filterAuthorReply(reasoning, true).text, 'Bonjour !')
})

test('streaming stops at the next dialogue without treating its internal abort as a user stop', async () => {
  const updates = [], stages = []
  const f = fixture({ generate(options) {
    for (const character of 'Parbleu ! Lisez donc.\nQuestion :') send(options, character)
    assert.equal(options.abortSignal.aborted, true)
    send(options, 'stale continuation')
    throw abortError()
  } })
  assert.equal(await f.generate(request({ onText: text => updates.push(text), onStage: stage => stages.push(stage) })), 'Parbleu ! Lisez donc.')
  assert.equal(updates.at(-1), 'Parbleu ! Lisez donc.')
  assert.ok(updates.length > 1)
  assert.ok(updates.every(text => !text.includes('Question') && !text.includes('stale')))
  assert.deepEqual(stages, ['loading', 'waiting', 'generating'])
  assert.equal(f.calls.engines, 1)
  assert.equal(AUTHOR_GENERATION_OPTIONS.top_p, 1)
})

test('preloading and multiple requests reuse one initialized engine with fresh messages', async () => {
  const f = fixture()
  const preload = f.backend.resource.load()
  assert.equal(preload, f.backend.resource.load())
  const first = f.generate(request())
  const second = f.generate(request({ locale: 'en', prompt: 'Greet me' }))
  await preload
  assert.equal(await first, 'Bonjour !')
  assert.equal(await second, 'Bonjour !')
  assert.equal(f.calls.engines, 1)
  assert.equal(f.backend.resource.getStatus(), 'ready')
})

test('cancellation while loading rejects immediately and lets the shared preload finish', async () => {
  const gate = Promise.withResolvers(), controller = new AbortController()
  const f = fixture({ loadEngine: () => gate.promise })
  const preload = f.backend.resource.load()
  const pending = f.generate(request({ signal: controller.signal, onText() { assert.fail('stale text') } }))
  await tick()
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(f.backend.resource.getStatus(), 'loading')
  gate.resolve()
  await preload
  assert.equal(f.calls.generation, 0)
  assert.equal(await f.generate(request()), 'Bonjour !')
  assert.equal(f.calls.engines, 1)
})

test('a cancelled queued request is skipped without poisoning the queue', async () => {
  const f = fixture(), gate = Promise.withResolvers(), waiting = Promise.withResolvers()
  const active = f.services.runExclusive(() => gate.promise)
  const controller = new AbortController()
  const pending = f.generate(request({ signal: controller.signal, onStage(stage) { if (stage === 'waiting') waiting.resolve() } }))
  await waiting.promise
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  gate.resolve()
  await active
  assert.equal(await f.generate(request()), 'Bonjour !')
  assert.equal(f.calls.generation, 1)
})

test('Stop suppresses old tokens and metrics; the next locale waits for stream cleanup', async () => {
  const entered = Promise.withResolvers(), finishOld = Promise.withResolvers(), controller = new AbortController()
  const oldUpdates = [], newUpdates = []
  const f = fixture({ async generate(options, calls) {
    if (calls.generation === 1) {
      send(options, 'Bonjour')
      entered.resolve()
      await finishOld.promise
      assert.equal(options.abortSignal.aborted, true)
      send(options, ' stale reply')
      finish(options)
      throw abortError()
    }
    assert.equal(options.messages[1].content, 'Greet me')
    send(options, 'Good morrow!')
    finish(options)
  } })
  const old = f.generate(request({ signal: controller.signal, onText: text => oldUpdates.push(text), onMetrics() { assert.fail('stale metrics') } }))
  await entered.promise
  controller.abort()
  await assert.rejects(old, { name: 'AbortError' })
  const current = f.generate(request({ locale: 'en', prompt: 'Greet me', onText: text => newUpdates.push(text) }))
  await tick()
  assert.equal(f.calls.generation, 1)
  finishOld.resolve()
  assert.equal(await current, 'Good morrow!')
  assert.equal(oldUpdates.at(-1), 'Bonjour')
  assert.equal(newUpdates.at(-1), 'Good morrow!')
  assert.equal(f.calls.engines, 1)
})

test('a GPU inference failure clears partial text, retries once on CPU and updates waiting requests', async () => {
  const updates = [], devices = []
  const f = fixture({ generate(options, calls) {
    if (calls.generation === 1) {
      send(options, 'Partial GPU answer')
      throw authorRuntimeError(new Error('GPU lost'), true)
    }
    send(options, 'CPU answer'); finish(options)
  } })
  const first = f.generate(request({ onText: text => updates.push(text), onPerformance: (_, backend) => devices.push(backend.device) }))
  const second = f.generate(request({ locale: 'en' }))
  assert.equal(await first, 'CPU answer')
  assert.equal(await second, 'CPU answer')
  assert.deepEqual(updates, ['Partial GPU answer', '', 'CPU answer'])
  assert.deepEqual(devices, ['wasm'])
  assert.deepEqual(f.calls.devices, ['webgpu', 'wasm'])
  assert.equal(f.calls.disposed, 1)
})

test('download and empty-reply failures remain retryable without GPU fallback', async () => {
  let attempts = 0
  const f = fixture({ loadEngine() { if (++attempts === 1) throw new Error('offline') }, generate() {} })
  await assert.rejects(f.generate(request()), /load-failed/)
  assert.equal(f.backend.resource.getStatus(), 'failed')
  await assert.rejects(f.generate(request()), /empty-reply/)
  assert.deepEqual(f.calls.devices, ['webgpu', 'webgpu'])
  assert.equal(f.calls.generation, 1)
})

test('native prompt counts enforce the budget too, without GPU fallback', async () => {
  const f = fixture({ generate(options) { options.onData({ choices: [], prompt_progress: { total: 1025 } }) } })
  await assert.rejects(f.generate(request()), /prompt-too-long/)
  assert.equal(f.calls.engines, 1)
})

test('metrics use native token counts and timings, ignoring metadata and reasoning chunks', async () => {
  let metrics
  const f = fixture({ async generate(options) {
    options.onData({ choices: [{ delta: { reasoning_content: 'hidden' } }] })
    await new Promise(resolve => setTimeout(resolve, 5))
    send(options, 'Many words in one chunk.')
    finish(options, 17)
  } })
  assert.equal(await f.generate(request({ onMetrics: value => { metrics = value } })), 'Many words in one chunk.')
  assert.equal(metrics.inputTokens, 300)
  assert.equal(metrics.generatedTokens, 17)
  assert.ok(metrics.firstTokenMs > 0)
  assert.ok(metrics.totalMs >= metrics.firstTokenMs)
  assert.equal(metrics.tokensPerSecond, 12.5)
})

test('missing native metrics never become invented token counts', async () => {
  const f = fixture({ generate(options) { send(options, 'Bonjour !') } })
  assert.equal(await f.generate(request({ onMetrics() { assert.fail('invented metrics') } })), 'Bonjour !')
})
