import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createModelResource } from '../src/lib/modelResource.ts'

test('preloading and user actions share one pending load and its ready result', async () => {
  const deferred = Promise.withResolvers()
  let calls = 0
  const resource = createModelResource(() => {
    calls += 1
    return deferred.promise
  })
  const states = []
  resource.subscribe(() => states.push(resource.getStatus()))

  assert.equal(resource.getStatus(), 'idle')
  assert.equal(calls, 0)
  const preload = resource.load()
  const action = resource.load()
  assert.equal(action, preload)
  assert.equal(resource.getStatus(), 'loading')
  await Promise.resolve()
  assert.equal(calls, 1)
  assert.equal(resource.getStatus(), 'loading')

  const model = { name: 'model' }
  deferred.resolve(model)
  assert.equal(await action, model)
  assert.equal(resource.getStatus(), 'ready')
  assert.equal(resource.load(), preload)
  assert.equal(await resource.load(), model)
  assert.equal(calls, 1)
  assert.deepEqual(states, ['loading', 'ready'])
})

test('a failed download is retried and unsubscribed views receive no updates', async () => {
  let attempts = 0
  const resource = createModelResource(async () => {
    attempts += 1
    if (attempts === 1) throw new Error('offline')
    return 'ready model'
  })
  const states = []
  const unsubscribe = resource.subscribe(() => states.push(resource.getStatus()))
  const preload = resource.load()
  assert.equal(resource.load(), preload)
  await assert.rejects(preload, /offline/)
  assert.equal(resource.getStatus(), 'failed')
  assert.deepEqual(states, ['loading', 'failed'])

  unsubscribe()
  const retry = resource.load()
  assert.notEqual(retry, preload)
  assert.equal(resource.getStatus(), 'loading')
  assert.equal(await retry, 'ready model')
  assert.equal(resource.getStatus(), 'ready')
  assert.equal(attempts, 2)
  assert.deepEqual(states, ['loading', 'failed'])
})

test('a synchronous loader failure cannot prevent other preloads from completing', async () => {
  const broken = createModelResource(() => { throw new Error('unsupported') })
  const working = createModelResource(async () => 'working')
  const results = await Promise.allSettled([broken.load(), working.load()])
  assert.deepEqual(results.map((result) => result.status), ['rejected', 'fulfilled'])
  assert.equal(broken.getStatus(), 'failed')
  assert.equal(working.getStatus(), 'ready')
})

test('retrying a tokenizer failure reuses model weights still loading in parallel', async () => {
  const deferred = Promise.withResolvers()
  let modelLoads = 0
  let tokenizerLoads = 0
  const model = createModelResource(() => {
    modelLoads += 1
    return deferred.promise
  })
  const tokenizer = createModelResource(async () => {
    tokenizerLoads += 1
    if (tokenizerLoads === 1) throw new Error('tokenizer download failed')
    return 'tokenizer'
  })
  const combined = createModelResource(() => Promise.all([model.load(), tokenizer.load()]))

  await assert.rejects(combined.load(), /tokenizer download failed/)
  assert.equal(model.getStatus(), 'loading')
  const retry = combined.load()
  deferred.resolve('weights')
  assert.deepEqual(await retry, ['weights', 'tokenizer'])
  assert.equal(await tokenizer.load(), 'tokenizer')
  assert.equal(modelLoads, 1)
  assert.equal(tokenizerLoads, 2)
})


test('invalidating a disposed model prevents an old load from overwriting its replacement', async () => {
  const old = Promise.withResolvers(), next = Promise.withResolvers()
  let calls = 0
  const resource = createModelResource(() => ++calls === 1 ? old.promise : next.promise)
  const stale = resource.load()
  const failure = assert.rejects(stale, /disposed/)
  await Promise.resolve()
  resource.invalidate()
  const fresh = resource.load()
  await Promise.resolve()
  old.reject(new Error('disposed'))
  await failure
  assert.equal(resource.getStatus(), 'loading')
  assert.equal(resource.load(), fresh)
  next.resolve('replacement')
  assert.equal(await fresh, 'replacement')
  assert.equal(resource.getStatus(), 'ready')
})
