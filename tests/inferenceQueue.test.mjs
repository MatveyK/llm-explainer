import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createInferenceQueue } from '../src/lib/inferenceQueue.ts'

test('prediction and generation share one queue, including after an inference failure', async () => {
  const run = createInferenceQueue()
  const gate = Promise.withResolvers()
  const events = []
  const generation = run(async () => {
    events.push('generate')
    await gate.promise
    throw new Error('inference failed')
  })
  const failed = assert.rejects(generation, /inference failed/)
  const prediction = run(async () => { events.push('predict'); return [0.1, 0.9] })
  await Promise.resolve()
  assert.deepEqual(events, ['generate'])
  gate.resolve()
  await failed
  assert.deepEqual(await prediction, [0.1, 0.9])
  assert.deepEqual(events, ['generate', 'predict'])
})

test('a request cancelled while waiting never enters the model', async () => {
  const run = createInferenceQueue()
  const gate = Promise.withResolvers()
  const active = run(() => gate.promise)
  const controller = new AbortController()
  let called = false
  const queued = run(async () => { called = true }, controller.signal)
  const cancelled = assert.rejects(queued, { name: 'AbortError' })
  controller.abort()
  gate.resolve()
  await active
  await cancelled
  assert.equal(called, false)
  assert.equal(await run(async () => 'usable'), 'usable')
})

test('resident model switches after active work, skips cancelled switches, and can reload after failure', async () => {
  const { createGenerationSessions } = await import('../src/lib/inferenceQueue.ts')
  const events = []
  let fail = true
  const sessions = createGenerationSessions({ prediction: 'base', author: 'instruct' }, model => ({
    async load() {
      events.push('load ' + model)
      if (model === 'instruct' && fail) { fail = false; throw Error('offline') }
    },
    dispose() { events.push('release ' + model) },
  }))
  const gate = Promise.withResolvers()
  const first = sessions.run('prediction', undefined, () => gate.promise)
  const controller = new AbortController()
  const cancelled = sessions.run('author', controller.signal, () => assert.fail('cancelled'))
  controller.abort()
  gate.resolve()
  await first
  await assert.rejects(cancelled, { name: 'AbortError' })
  assert.deepEqual(events, ['load base'])
  await assert.rejects(sessions.run('author', undefined, async () => {}), /load-failed/)
  assert.equal(sessions.resource('prediction').getStatus(), 'idle')
  assert.equal(sessions.resource('author').getStatus(), 'failed')
  await sessions.run('author', undefined, async () => {})
  assert.deepEqual(events, ['load base', 'release base', 'load instruct', 'load instruct'])
  sessions.dispose()
  assert.equal(events.at(-1), 'release instruct')
})

test('stopping a cold download frees the worker for a queued model', async () => {
  const { createGenerationSessions } = await import('../src/lib/inferenceQueue.ts')
  const downloading = Promise.withResolvers()
  const started = Promise.withResolvers()
  const sessions = createGenerationSessions({ prediction: 'base', author: 'chat' }, id => ({
    load() {
      if (id === 'base') return Promise.resolve()
      started.resolve()
      return downloading.promise
    },
    dispose() { downloading.reject(new DOMException('Stopped', 'AbortError')) },
  }))
  const stop = new AbortController()
  const author = sessions.run('author', stop.signal, () => assert.fail('cancelled inference'))
  await started.promise
  const wheel = sessions.run('prediction', undefined, async () => 'ready')
  stop.abort()
  await assert.rejects(author, { name: 'AbortError' })
  assert.equal(await wheel, 'ready')
  assert.equal(sessions.resource('author').getStatus(), 'idle')
})
