import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyProgress, trackModelFiles } from '../src/lib/modelProgress.ts'
import { createModelResource, observeModelDownloads } from '../src/lib/modelResource.ts'

test('expected weight sizes and repeated chunk updates count each file once', () => {
  let latest
  const report = trackModelFiles(progress => { latest = progress })
  const send = (status, file, details) => report({ status, name: 'model', file, ...details })
  send('download', 'config')
  report({ status: 'progress_total', name: 'model', files: {
    config: { loaded: 10, total: 10 }, weights: { loaded: 0, total: 990 },
  } })
  send('progress', 'config', { loaded: 10, total: 10 })
  send('done', 'config')
  assert.deepEqual(latest, { loaded: 10, total: 1000, downloading: true, unknownSize: false })
  send('download', 'weights')
  send('progress', 'weights', { loaded: 400, total: 990 })
  send('progress', 'weights', { loaded: 400, total: 990 })
  // A second transfer triggers publication of the latest counters.
  send('download', 'tokenizer')
  assert.equal(latest.loaded, 410)
  assert.equal(latest.total, 1000)
  assert.equal(latest.unknownSize, true)
  send('progress', 'tokenizer', { loaded: 20, total: 100 })
  assert.deepEqual(latest, { loaded: 430, total: 1100, downloading: true, unknownSize: false })
})

test('an unmeasured stream stays indeterminate until done, even with a growing reported total', () => {
  let latest
  const report = trackModelFiles(progress => { latest = progress })
  const file = { name: 'model', file: 'weights' }
  report({ ...file, status: 'download' })
  for (const loaded of [16, 32, 64]) {
    report({ ...file, status: 'progress', loaded, total: loaded })
    assert.equal(latest.unknownSize, true)
  }
  report({ ...file, status: 'done' })
  assert.deepEqual(latest, { loaded: 64, total: 64, downloading: false, unknownSize: false })
})

test('overlapping loads keep completed bytes until preparation finishes and start a fresh batch on retry', async () => {
  let latest
  const pending = []
  const resource = () => createModelResource(report => {
    const deferred = Promise.withResolvers()
    pending.push({ ...deferred, report })
    return deferred.promise
  })
  const small = resource()
  const large = resource()
  const stop = observeModelDownloads([small, large], value => { latest = value })
  assert.equal(latest, null)
  const one = small.load()
  const two = large.load()
  await Promise.resolve()
  pending[0].report({ loaded: 10, total: 10, downloading: false, unknownSize: false })
  pending[1].report({ loaded: 30, total: 90, downloading: true, unknownSize: false })
  pending[0].resolve()
  await one
  assert.deepEqual(latest, { loaded: 40, total: 100, downloading: true, unknownSize: false })
  pending[1].report({ loaded: 90, total: 90, downloading: false, unknownSize: false })
  assert.deepEqual(latest, { loaded: 100, total: 100, downloading: false, unknownSize: false })
  pending[1].reject(new Error('init failed'))
  await assert.rejects(two, /init failed/)
  assert.equal(latest, null)
  const retry = large.load()
  await Promise.resolve()
  pending[1].report({ loaded: 50, total: 90, downloading: true, unknownSize: false })
  assert.deepEqual(latest, emptyProgress)
  pending[2].resolve()
  await retry
  assert.equal(latest, null)
  stop()
})
