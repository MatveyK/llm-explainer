import assert from 'node:assert/strict'
import { test } from 'node:test'
import { selectQwenBackend } from '../src/lib/qwenBackend.ts'
import { createQwenWorkerClient } from '../src/lib/qwenWorkerClient.ts'

const cpu = { device: 'wasm', dtype: 'q8' }
const gpu = { device: 'webgpu', dtype: 'q4f16' }
const tick = () => new Promise(resolve => setImmediate(resolve))

test('GPU selection requires an available adapter with half-precision support', async () => {
  assert.deepEqual(await selectQwenBackend(), cpu)
  assert.deepEqual(await selectQwenBackend({ requestAdapter: async () => null }), cpu)
  assert.deepEqual(await selectQwenBackend({ requestAdapter: async () => { throw Error('denied') } }), cpu)
  for (const supported of [true, false]) {
    const api = { async requestAdapter(options) {
      assert.equal(options.powerPreference, 'high-performance')
      return { features: new Set(supported ? ['shader-f16'] : []) }
    } }
    assert.deepEqual(await selectQwenBackend(api), supported ? gpu : cpu)
  }
  assert.deepEqual(await selectQwenBackend({ requestAdapter() { assert.fail('CPU fallback must not probe the GPU again') } }, true), cpu)
})

function fixture() {
  const workers = []
  const client = createQwenWorkerClient(() => {
    const worker = {
      messages: [], terminated: false,
      postMessage(message) { this.messages.push(message) },
      terminate() { this.terminated = true },
      emit(message) { this.onmessage({ data: message }) },
      result(request, value) { this.emit({ id: request.id, type: 'result', value }) },
      fail(request, retryOnCpu = true) { this.emit({ id: request.id, type: 'error', name: 'Error', message: 'inference failed', retryOnCpu }) },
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

test('preloading and concurrent predictions share one worker and initialization', async () => {
  const { client, workers } = fixture()
  const ready = client.load()
  assert.equal(client.load(), ready)
  const first = client.predict('Bonjour', 0.8)
  const second = client.predict('Hello', 1)
  const worker = workers[0]
  assert.equal(worker.messages.length, 1)
  worker.result(worker.messages[0], gpu)
  await tick()
  assert.deepEqual(worker.messages.slice(1).map(message => message.type), ['predict', 'predict'])
  worker.result(worker.messages[1], [{ id: '1', token: 'Paris', probability: 1 }])
  worker.result(worker.messages[2], [])
  assert.equal((await first)[0].token, 'Paris')
  assert.deepEqual(await second, [])
  assert.equal(workers.length, 1)
  assert.deepEqual(await ready, gpu)
})

test('GPU load failure terminates its worker before loading CPU weights and caches the fallback', async () => {
  const { client, workers } = fixture()
  const ready = client.load()
  workers[0].fail(workers[0].messages[0])
  await tick()
  assert.equal(workers[0].terminated, true)
  assert.equal(workers[1].messages[0].forceCpu, true)
  workers[1].result(workers[1].messages[0], cpu)
  assert.deepEqual(await ready, cpu)
  assert.deepEqual(await client.load(), cpu)
  assert.equal(workers.length, 2)
})

test('a GPU inference failure restarts concurrent predictions on a single CPU worker', async () => {
  const { client, workers } = await loaded()
  const first = client.predict('Hello', 1)
  const second = client.predict('Bonjour', 0.8)
  await tick()
  const old = workers[0]
  old.fail(old.messages[1])
  await tick()
  const fallback = workers[1]
  assert.equal(old.terminated, true)
  assert.equal(fallback.messages.length, 1)
  fallback.result(fallback.messages[0], cpu)
  await tick()
  for (const message of fallback.messages.slice(1)) fallback.result(message, [])
  assert.deepEqual(await first, [])
  assert.deepEqual(await second, [])
  assert.equal(workers.length, 2)
})

test('cancellation rejects immediately, discards old completion and leaves the worker usable', async () => {
  const { client, workers } = await loaded()
  const worker = workers[0]
  const controller = new AbortController()
  const old = client.predict('Bonjour', 1, controller.signal)
  const rejected = assert.rejects(old, { name: 'AbortError' })
  await tick()
  const request = worker.messages[1]
  controller.abort()
  await rejected
  assert.deepEqual(worker.messages[2], { type: 'cancel', id: request.id })
  worker.result(request, [{ token: 'stale' }])
  const next = client.predict('Paris', 0.8)
  await tick()
  worker.result(worker.messages[3], [])
  assert.deepEqual(await next, [])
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
  workers[1].fail(workers[1].messages[0], false)
  await rejected
  const retry = client.load()
  workers[1].result(workers[1].messages[1], cpu)
  assert.deepEqual(await retry, cpu)
  assert.equal(workers.length, 2)
})
