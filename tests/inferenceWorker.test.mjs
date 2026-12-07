import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getInferenceFallback, selectInferenceBackend } from '../src/lib/inferenceBackend.ts'
import { createInferenceWorkerClient } from '../src/lib/inferenceWorkerClient.ts'

const cpu = { device: 'wasm', dtype: 'fp16' }
const compact = { device: 'wasm', dtype: 'fp32', model_file_name: 'model_q4f32' }
const gpu = { device: 'webgpu', dtype: 'q4f16' }
const tick = () => new Promise(resolve => setImmediate(resolve))

test('GPU selection uses the matching 4-bit export with or without half-precision support', async () => {
  assert.deepEqual(await selectInferenceBackend(), cpu)
  assert.deepEqual(await selectInferenceBackend({ requestAdapter: async () => null }), cpu)
  assert.deepEqual(await selectInferenceBackend({ requestAdapter: async () => { throw Error('denied') } }), cpu)
  for (const supported of [true, false]) {
    const api = { async requestAdapter(options) {
      assert.equal(options.powerPreference, 'high-performance')
      return { features: new Set(supported ? ['shader-f16'] : []) }
    } }
    assert.deepEqual(await selectInferenceBackend(api), supported ? gpu : { device: 'webgpu', dtype: 'q4' })
  }
  assert.deepEqual(await selectInferenceBackend({ requestAdapter() { assert.fail('CPU fallback must not probe the GPU again') } }, 'fp16'), cpu)
})

function fixture() {
  const workers = []
  const client = createInferenceWorkerClient(() => {
    const worker = {
      messages: [], terminated: false,
      postMessage(message) { this.messages.push(message) },
      terminate() { this.terminated = true },
      emit(message) { this.onmessage({ data: message }) },
      result(request, value) { this.emit({ id: request.id, type: 'result', value }) },
      fail(request, retryWith = 'fp16') { this.emit({ id: request.id, type: 'error', name: 'Error', message: 'inference failed', retryWith }) },
    }
    workers.push(worker)
    return worker
  })
  return { client, workers }
}

async function loaded(backend = gpu) {
  const f = fixture()
  const ready = f.client.load()
  f.workers[0].result(f.workers[0].messages[0], backend)
  await ready
  return f
}

test('preloading, prediction and generation share one worker and one initialization', async () => {
  const { client, workers } = fixture()
  const ready = client.load()
  assert.equal(client.load(), ready)
  const prediction = client.predict('Bonjour', 0.8)
  const updates = []
  const generation = client.generate({ locale: 'fr', prompt: 'Pourquoi ?', signal: new AbortController().signal, onText: text => updates.push(text) })
  const worker = workers[0]
  assert.equal(worker.messages.length, 1)
  worker.result(worker.messages[0], gpu)
  await tick()
  const [, predict, generate] = worker.messages
  assert.equal(predict.type, 'predict')
  assert.equal(generate.type, 'generate')
  worker.emit({ id: generate.id, type: 'text', text: 'Parbleu !' })
  worker.result(generate, 'Parbleu !')
  worker.result(predict, [{ id: '1', token: 'Paris', probability: 1 }])
  assert.equal((await prediction)[0].token, 'Paris')
  assert.equal(await generation, 'Parbleu !')
  assert.deepEqual(updates, ['Parbleu !'])
  assert.equal(workers.length, 1)
  assert.deepEqual(await ready, gpu)
})

test('GPU load failure terminates its worker before loading CPU weights and caches the fallback', async () => {
  const { client, workers } = fixture()
  const ready = client.load()
  workers[0].fail(workers[0].messages[0])
  await tick()
  assert.equal(workers[0].terminated, true)
  assert.equal(workers[1].messages[0].cpuProfile, 'fp16')
  workers[1].result(workers[1].messages[0], cpu)
  assert.deepEqual(await ready, cpu)
  assert.deepEqual(await client.load(), cpu)
  assert.equal(workers.length, 2)
})

test('a GPU inference failure restarts concurrent requests on a single CPU worker and clears partial text', async () => {
  const { client, workers } = await loaded()
  const updates = []
  const generation = client.generate({ locale: 'fr', prompt: 'Bonjour', signal: new AbortController().signal, onText: text => updates.push(text) })
  const prediction = client.predict('Bonjour', 0.8)
  await tick()
  const old = workers[0]
  const generate = old.messages.find(message => message.type === 'generate')
  old.emit({ id: generate.id, type: 'text', text: 'Incomplete GPU output' })
  old.fail(generate)
  await tick()
  const fallback = workers[1]
  assert.equal(old.terminated, true)
  assert.equal(fallback.messages.length, 1)
  fallback.result(fallback.messages[0], cpu)
  await tick()
  for (const message of fallback.messages.slice(1)) fallback.result(message, message.type === 'generate' ? 'CPU reply' : [])
  assert.equal(await generation, 'CPU reply')
  assert.deepEqual(await prediction, [])
  assert.deepEqual(updates, ['Incomplete GPU output', ''])
  assert.equal(workers.length, 2)
})

test('Stop immediately rejects, sends cancellation and discards old text, metrics and completion', async () => {
  const { client, workers } = await loaded()
  const worker = workers[0]
  const controller = new AbortController()
  const updates = []
  const old = client.generate({ locale: 'fr', prompt: 'Bonjour', signal: controller.signal, onText: text => updates.push(text) }, () => assert.fail('stale metrics'))
  const rejected = assert.rejects(old, { name: 'AbortError' })
  await tick()
  const request = worker.messages[1]
  controller.abort()
  await rejected
  assert.deepEqual(worker.messages[2], { type: 'cancel', id: request.id })
  worker.emit({ id: request.id, type: 'text', text: 'stale' })
  worker.emit({ id: request.id, type: 'metrics', metrics: {}, backend: gpu })
  worker.result(request, 'stale')
  const next = client.predict('Paris', 0.8)
  await tick()
  worker.result(worker.messages[3], [])
  assert.deepEqual(await next, [])
  assert.deepEqual(updates, [])
  assert.equal(workers.length, 1)
})

test('cancellation during initialization never submits inference', async () => {
  const { client, workers } = fixture()
  const controller = new AbortController()
  const request = client.predict('Paris', 0.8, controller.signal)
  controller.abort()
  const rejected = assert.rejects(request, { name: 'AbortError' })
  workers[0].result(workers[0].messages[0], gpu)
  await rejected
  assert.equal(workers[0].messages.length, 1)
})

test('a worker crash rejects pending calls and later requests can initialize a fresh worker', async () => {
  const { client, workers } = await loaded(cpu)
  const request = client.predict('Paris', 0.8)
  const rejected = assert.rejects(request, /crashed/)
  await tick()
  workers[0].onerror({ message: 'crashed', preventDefault() {} })
  await rejected
  assert.equal(workers[0].terminated, true)
  const next = client.predict('Paris', 0.8)
  workers[1].result(workers[1].messages[0], cpu)
  await tick()
  workers[1].result(workers[1].messages[1], [])
  assert.deepEqual(await next, [])
})

test('CPU failure remains retryable without repeatedly trying GPU or creating extra workers', async () => {
  const { client, workers } = fixture()
  const request = client.load()
  const rejected = assert.rejects(request, /inference failed/)
  workers[0].fail(workers[0].messages[0])
  await tick()
  workers[1].fail(workers[1].messages[0], null)
  await rejected
  const retry = client.load()
  workers[1].result(workers[1].messages[1], cpu)
  assert.deepEqual(await retry, cpu)
  assert.equal(workers.length, 2)
})

test('an incompatible half-precision CPU session retries once with the compact 4-bit export', async () => {
  assert.deepEqual(await selectInferenceBackend(undefined, 'compact'), compact)
  assert.equal(getInferenceFallback(cpu, Error("Can't create a session")), 'compact')
  assert.equal(getInferenceFallback(cpu, Error('Failed to fetch')), undefined)
  assert.equal(getInferenceFallback(compact, Error('out of memory')), undefined)
  const { client, workers } = fixture()
  const ready = client.load()
  workers[0].fail(workers[0].messages[0])
  await tick()
  workers[1].fail(workers[1].messages[0], 'compact')
  await tick()
  assert.equal(workers[1].terminated, true)
  assert.equal(workers[2].messages[0].cpuProfile, 'compact')
  workers[2].result(workers[2].messages[0], compact)
  assert.deepEqual(await ready, compact)
  assert.deepEqual(await client.load(), compact)
})
