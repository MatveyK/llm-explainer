import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createModelLoadQueue } from '../src/lib/modelLoadQueue.ts'
import { createGenerationSessions } from '../src/lib/inferenceQueue.ts'

const tick = () => new Promise(resolve => setImmediate(resolve))

test('startup runs once in order, promotes demo clicks, and follows the latest language', async () => {
  const queue = createModelLoadQueue()
  const order = []
  const gates = new Map()
  function stage(key) {
    const gate = Promise.withResolvers()
    gates.set(key, gate)
    return { key, load: async () => { order.push(key); await gate.promise } }
  }
  const [wheel, tokenizer, embedding, en, fr, author] = ['prediction', 'tokenizer', 'embedding', 'attention-en', 'attention-fr', 'author-files'].map(stage)
  const stages = locale => [wheel, tokenizer, embedding, locale, author]
  queue.setBackground(stages(en))
  queue.setBackground(stages(en))
  const wheelClick = queue.request(wheel)
  const embeddingClick = queue.request(embedding)
  assert.equal(queue.request(embedding), embeddingClick)
  queue.setBackground(stages(fr))
  await tick()
  assert.deepEqual(order, ['prediction'])
  gates.get('prediction').resolve()
  await wheelClick
  await tick()
  assert.deepEqual(order, ['prediction', 'embedding'])
  for (const key of ['embedding', 'tokenizer', 'attention-fr', 'author-files']) {
    assert.equal(queue.getActive(), key)
    gates.get(key).resolve()
    await tick()
  }
  await embeddingClick
  queue.setBackground(stages(fr))
  assert.equal(queue.getActive(), undefined)
  assert.deepEqual(order, ['prediction', 'embedding', 'tokenizer', 'attention-fr', 'author-files'])
})

test('a failed stage advances, an immediate retry succeeds, and cancelled queued loads are skipped', async () => {
  const queue = createModelLoadQueue()
  const gate = Promise.withResolvers()
  const wheel = { key: 'prediction', load: () => gate.promise }
  queue.setBackground([wheel])
  const failed = assert.rejects(queue.request(wheel), /offline/)
  const controller = new AbortController()
  const cancelled = queue.request({ key: 'author', load: () => assert.fail('cancelled') }, controller.signal)
  const stopped = assert.rejects(cancelled, { name: 'AbortError' })
  controller.abort()
  gate.reject(Error('offline'))
  await failed
  await stopped
  let retried = false
  await queue.request({ key: 'prediction', load: async () => { retried = true } })
  assert.ok(retried)
})

test('a warm wheel runs during author prefetch, then the author takes over its memory slot', async () => {
  const queue = createModelLoadQueue()
  const gate = Promise.withResolvers()
  const events = []
  const sessions = createGenerationSessions({ prediction: 'wheel', author: 'writer' }, id => ({
    async load() { events.push('init ' + id) },
    dispose() { events.push('release ' + id) },
  }), queue.request)
  queue.setBackground([sessions.wheelPreload, { key: 'author-files', load: () => gate.promise }])
  await tick()
  await sessions.run('prediction', undefined, async () => events.push('predict'))
  const generation = sessions.run('author', undefined, async () => events.push('generate'))
  await tick()
  assert.deepEqual(events, ['init wheel', 'predict'])
  assert.equal(queue.getActive(), 'author-files')
  gate.resolve()
  await generation
  assert.deepEqual(events, ['init wheel', 'predict', 'release wheel', 'init writer', 'generate'])
})

test('leaving Training before its queued warm-up starts preserves the wheel', async () => {
  const queue = createModelLoadQueue()
  const gate = Promise.withResolvers()
  const loads = []
  const sessions = createGenerationSessions({ prediction: 'wheel', author: 'writer' }, id => ({
    async load() { loads.push(id) },
    dispose() {},
  }), queue.request)
  queue.setBackground([sessions.wheelPreload, { key: 'attention-fr', load: () => gate.promise }])
  await tick()
  const visit = new AbortController()
  const stopped = assert.rejects(sessions.prepare('author', visit.signal), { name: 'AbortError' })
  await tick()
  visit.abort()
  await stopped
  gate.resolve()
  await tick()
  assert.deepEqual(loads, ['wheel'])
  assert.equal(sessions.resource('prediction').getStatus(), 'ready')
})

test('Generate joins a Training warm-up already in progress, even if the chapter then leaves view', async () => {
  const queue = createModelLoadQueue()
  const gate = Promise.withResolvers()
  const events = []
  const sessions = createGenerationSessions({ prediction: 'wheel', author: 'writer' }, id => ({
    async load() {
      events.push('load ' + id)
      if (id === 'writer') await gate.promise
    },
    dispose() { events.push('release ' + id) },
  }), queue.request)
  queue.setBackground([sessions.wheelPreload])
  await tick()
  const visit = new AbortController()
  const warmup = sessions.prepare('author', visit.signal)
  await tick()
  const generate = sessions.run('author', undefined, async () => events.push('generate'))
  const left = assert.rejects(warmup, { name: 'AbortError' })
  visit.abort()
  await left
  assert.deepEqual(events, ['load wheel', 'release wheel', 'load writer'])
  gate.resolve()
  await generate
  assert.deepEqual(events, ['load wheel', 'release wheel', 'load writer', 'generate'])
  assert.equal(sessions.resource('author').getStatus(), 'ready')
})
