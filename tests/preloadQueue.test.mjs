import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPreloadQueue } from '../src/lib/preloadQueue.ts'
import { createModelResource } from '../src/lib/modelResource.ts'
import { getInferenceThreads } from '../src/lib/inferenceThreads.ts'

const tick = () => new Promise(resolve => setImmediate(resolve))

test('startup loads one model at a time, yielding to input and deduplicating locale/remount preloads', async () => {
  const events = [], gate = Promise.withResolvers()
  const enqueue = createPreloadQueue(async () => { events.push('yield') })
  const first = createModelResource(async () => { events.push('first'); await gate.promise; return 1 })
  const second = createModelResource(async () => { events.push('second'); return 2 })
  const a = enqueue(first), b = enqueue(second)
  assert.equal(enqueue(first), a)
  assert.equal(enqueue(second), b)
  await tick()
  assert.deepEqual(events, ['yield', 'first'])
  gate.resolve()
  assert.deepEqual(await Promise.all([a, b]), [1, 2])
  assert.deepEqual(events, ['yield', 'first', 'yield', 'second'])
})

test('a failed preload releases the queue and remains retryable', async () => {
  let attempts = 0
  const enqueue = createPreloadQueue(async () => {})
  const broken = createModelResource(async () => { if (++attempts === 1) throw Error('offline'); return 'recovered' })
  const working = createModelResource(async () => 'working')
  const failed = assert.rejects(enqueue(broken), /offline/)
  const next = enqueue(working)
  await failed
  assert.equal(await next, 'working')
  assert.equal(await enqueue(broken), 'recovered')
})

test('independent inference runtimes leave CPU capacity for the page', () => {
  for (const cores of [1, 2, 4, 8, 16, 32]) {
    assert.equal(getInferenceThreads(cores, false), 1)
    assert.equal(getInferenceThreads(cores, true), cores < 4 ? 1 : 2)
  }
})
