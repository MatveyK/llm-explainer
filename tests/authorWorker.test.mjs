import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAuthorWorkerClient } from '../src/lib/authorWorkerClient.ts'

const tick = () => new Promise(resolve => setImmediate(resolve))
const cpu = { runtime: 'wllama', modelId: 'test', quantization: 'Q4_K_M', device: 'wasm', threads: 2 }
const request = overrides => ({ locale: 'fr', prompt: 'Bonjour', signal: new AbortController().signal, onText() {}, ...overrides })
function fixture() {
  const workers = []
  const client = createAuthorWorkerClient(() => {
    const worker = {
      messages: [], terminated: false,
      postMessage(message) { this.messages.push(message) },
      terminate() { this.terminated = true },
      emit(data) { this.onmessage({ data }) },
      result(message, value) { this.emit({ id: message.id, type: 'result', value }) },
    }
    workers.push(worker)
    return worker
  })
  return { client, workers }
}

test('preloading shares a worker and pending promise across tokenizer/model status events', async () => {
  const { client, workers } = fixture()
  const states = []
  client.resource.subscribe(() => states.push(client.resource.getStatus()))
  const load = client.resource.load()
  assert.equal(client.resource.load(), load)
  await tick()
  const worker = workers[0]
  worker.emit({ type: 'status', status: 'loading' })
  assert.equal(client.resource.load(), load)
  assert.equal(worker.messages.length, 1)
  worker.emit({ type: 'status', status: 'ready' })
  worker.result(worker.messages[0], cpu)
  assert.equal(await load, cpu)
  assert.equal(client.resource.load(), load)
  assert.equal(states.at(-1), 'ready')
})

test('Stop immediately rejects even when the worker is blocked in initialization; preloading continues', async () => {
  const { client, workers } = fixture()
  const load = client.resource.load()
  await tick()
  const controller = new AbortController()
  const pending = client.generate(request({ signal: controller.signal, onText() { assert.fail('stale text') }, onMetrics() { assert.fail('stale metrics') } }))
  const cancelled = assert.rejects(pending, { name: 'AbortError' })
  const worker = workers[0], generation = worker.messages[1]
  controller.abort()
  await cancelled
  assert.deepEqual(worker.messages[2], { type: 'cancel', id: generation.id })
  worker.emit({ id: generation.id, type: 'text', text: 'old reply' })
  worker.emit({ id: generation.id, type: 'metrics', metrics: {}, backend: cpu })
  worker.result(generation, 'old reply')
  worker.emit({ type: 'status', status: 'ready' })
  worker.result(worker.messages[0], cpu)
  assert.equal(await load, cpu)
  assert.equal(worker.terminated, false)
})

test('plain data crosses the boundary and streaming/metrics reach the current request', async () => {
  const { client, workers } = fixture()
  const texts = [], stages = [], metrics = []
  const generation = client.generate(request({ onText: text => texts.push(text), onStage: stage => stages.push(stage), onPerformance: (value, backend) => metrics.push([value, backend]) }))
  const worker = workers[0], command = worker.messages[0]
  assert.deepEqual(structuredClone(command), { type: 'generate', locale: 'fr', prompt: 'Bonjour', id: 1 })
  worker.emit({ id: 1, type: 'stage', stage: 'generating' })
  worker.emit({ id: 1, type: 'text', text: 'Bonjour !' })
  worker.emit({ id: 1, type: 'metrics', metrics: { generatedTokens: 3 }, backend: cpu })
  worker.result(command, 'Bonjour !')
  assert.equal(await generation, 'Bonjour !')
  assert.deepEqual(texts, ['Bonjour !'])
  assert.deepEqual(stages, ['generating'])
  assert.deepEqual(metrics, [[{ generatedTokens: 3 }, cpu]])
})

test('worker crashes reject all requests; retries create one fresh worker and ignore late messages', async () => {
  const { client, workers } = fixture()
  const load = client.resource.load()
  const failedLoad = assert.rejects(load, /crashed/)
  await tick()
  const generation = client.generate(request())
  const failedGeneration = assert.rejects(generation, /crashed/)
  const old = workers[0]
  old.onerror({ message: 'crashed', preventDefault() {} })
  await Promise.all([failedLoad, failedGeneration])
  assert.equal(old.terminated, true)
  assert.equal(client.resource.getStatus(), 'failed')
  const retry = client.resource.load()
  await tick()
  old.emit({ type: 'status', status: 'ready' })
  assert.equal(client.resource.getStatus(), 'loading')
  workers[1].emit({ type: 'status', status: 'ready' })
  workers[1].result(workers[1].messages[0], cpu)
  assert.equal(await retry, cpu)
})

test('runtime replacement invalidates a settled preload; disposal before initialization creates no worker', async () => {
  const { client, workers } = fixture()
  const load = client.resource.load()
  await tick()
  workers[0].emit({ type: 'status', status: 'ready' })
  workers[0].result(workers[0].messages[0], cpu)
  await load
  workers[0].emit({ type: 'status', status: 'idle' })
  const reload = client.resource.load()
  assert.notEqual(reload, load)
  await tick()
  workers[0].emit({ type: 'status', status: 'ready' })
  workers[0].result(workers[0].messages[1], cpu)
  await reload
  const second = fixture()
  const pending = second.client.resource.load()
  second.client.dispose()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(second.workers.length, 0)
  assert.equal(second.client.resource.getStatus(), 'idle')
})
