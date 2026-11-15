import assert from 'node:assert/strict'
import { test } from 'node:test'
import { authorRuntimeError, createAuthorBackend } from '../src/lib/authorBackend.ts'

const cpu = { device: 'wasm' }, gpu = { device: 'webgpu' }

test('GPU initialization failure disposes before CPU reload and remembers the fallback', async () => {
  const events = []
  const backend = createAuthorBackend(async () => ({
    async load(forceCpu) {
      events.push(forceCpu ? 'load-cpu' : 'load-gpu')
      if (!forceCpu) throw authorRuntimeError(new Error('GPU initialization failed'), true)
      return cpu
    },
    async dispose() { events.push('dispose') },
  }))
  const initial = backend.resource.load()
  assert.equal(initial, backend.resource.load())
  const session = await initial
  assert.equal(session.backend, cpu)
  assert.equal(await backend.resource.load(), session)
  assert.deepEqual(events, ['load-gpu', 'dispose', 'load-cpu'])
  assert.equal(await backend.recover(session, authorRuntimeError(new Error('CPU failed'), false)), false)
  assert.equal(backend.resource.getStatus(), 'idle')
  await backend.resource.load()
  assert.deepEqual(events, ['load-gpu', 'dispose', 'load-cpu', 'dispose', 'load-cpu'])
})

test('download failure is retried on the same device and application errors preserve the session', async () => {
  let attempts = 0, disposed = 0
  const backend = createAuthorBackend(async () => ({
    async load(forceCpu) {
      assert.equal(forceCpu, false)
      if (++attempts === 1) throw new Error('download failed')
      return gpu
    },
    async dispose() { disposed += 1 },
  }))
  await assert.rejects(backend.resource.load(), /download failed/)
  assert.equal(backend.resource.getStatus(), 'failed')
  const session = await backend.resource.load()
  for (const error of [new DOMException('Aborted', 'AbortError'), new Error('empty-reply'), new Error('prompt-too-long')]) {
    assert.equal(await backend.recover(session, error), false)
  }
  assert.equal(disposed, 1)
  assert.equal(await backend.resource.load(), session)
})

test('disposal during initialization releases the eventual model and prevents reuse', async () => {
  const gate = Promise.withResolvers(), entered = Promise.withResolvers()
  let disposed = 0
  const backend = createAuthorBackend(async () => ({
    async load() { entered.resolve(); await gate.promise; return cpu },
    async dispose() { disposed += 1 },
  }))
  const load = backend.resource.load()
  const aborted = assert.rejects(load, { name: 'AbortError' })
  await entered.promise
  await backend.dispose()
  gate.resolve()
  await aborted
  assert.equal(disposed, 1)
  assert.equal(backend.resource.getStatus(), 'idle')
  await assert.rejects(backend.resource.load(), { name: 'AbortError' })
})
