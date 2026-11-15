import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createInferenceQueue } from '../src/lib/inferenceQueue.ts'

test('requests sharing a model run sequentially, including after an inference failure', async () => {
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
