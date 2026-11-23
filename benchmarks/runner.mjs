// An isolated GPU-disabled Chromium runs the production inference worker over its DevTools pipe.
import { spawn, execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, appendFile, rm } from 'node:fs/promises'
import { tmpdir, cpus, totalmem } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'

const { values, positionals: [key, demo] } = parseArgs({
  allowPositionals: true,
  options: {
    revision: { type: 'string' },
    cases: { type: 'string' },
    strategies: { type: 'string', default: 'current,brief,two-examples,matched-example' },
    decoding: { type: 'string', default: 'current' },
    repeats: { type: 'string', default: '3' },
    limit: { type: 'string', default: '99' },
    locales: { type: 'string', default: 'fr,en' },
    steps: { type: 'string', default: '4' },
  },
})

if (!['wheel', 'author', 'lesson', 'wheel-check'].includes(demo)) {
  throw Error('Usage: node benchmarks/runner.mjs MODEL wheel|author|lesson|wheel-check [options]')
}
const folder = join('.cache/demo-benchmark', key)
const revisions = await readdir(folder)
if (!values.revision && revisions.length !== 1) throw Error('Specify --revision for this model')
const revision = values.revision || revisions[0]
const manifest = JSON.parse(await readFile(join(folder, revision, 'manifest.json'), 'utf8'))
const resultDir = join(process.env.BENCH_RESULTS || '.cache/demo-benchmark', key, revision)
await mkdir(resultDir, { recursive: true })
const output = join(resultDir, demo + '.jsonl')
const previous = await readFile(output, 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error
  return ''
})

const config = {
  demo, modelKey: key, modelPath: '/.cache/demo-benchmark/' + key + '/' + revision,
  cases: values.cases?.split(',').map(Number),
  locales: values.locales.split(','),
  strategies: values.strategies.split(','),
  repeats: Number(values.repeats),
  decoding: values.decoding,
  limit: Number(values.limit),
  stepCount: Number(values.steps),
  skip: previous.trim().split('\n').filter(Boolean).map(line => JSON.parse(line).id).filter(Boolean),
}
if (!config.locales.every(locale => ['fr', 'en'].includes(locale))
    || !config.strategies.every(strategy => ['current', 'brief', 'two-examples', 'matched-example'].includes(strategy))
    || !['current', 'greedy', 'low'].includes(config.decoding)
    || ![config.repeats, config.limit, config.stepCount].every(value => Number.isInteger(value) && value > 0)
    || config.cases?.some(index => !Number.isInteger(index) || index < 0 || index >= 9)) {
  throw Error('Invalid experiment selection')
}

const origin = process.env.BENCH_ORIGIN || 'http://127.0.0.1:5182'
const profile = await mkdtemp(join(tmpdir(), 'demo-model-bench-'))
const executable = process.env.CHROMIUM || (process.platform === 'darwin'
  ? '/Applications/Chromium.app/Contents/MacOS/Chromium' : 'chromium')
const browser = spawn(executable, [
  '--remote-debugging-pipe', '--headless', '--disable-gpu', '--disable-features=WebGPU',
  '--use-mock-keychain', '--no-first-run', '--disable-background-networking',
  '--disable-dev-shm-usage', '--user-data-dir=' + profile, 'about:blank',
], { stdio: ['ignore', 'ignore', 'inherit', 'pipe', 'pipe'] })

const pending = new Map()
let sequence = 0
let buffer = ''
let dead
let peakRssKiB = 0
function fail(error) {
  dead = error
  for (const task of pending.values()) task.reject(error)
  pending.clear()
}
browser.on('error', fail)
browser.on('exit', (code, signal) => fail(Error('Chromium exited: ' + (signal || code))))

function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    if (dead) return reject(dead)
    const id = ++sequence
    pending.set(id, { resolve, reject })
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0')
  })
}

browser.stdio[4].setEncoding('utf8')
browser.stdio[4].on('data', data => {
  buffer += data
  let boundary
  while ((boundary = buffer.indexOf('\0')) >= 0) {
    const event = JSON.parse(buffer.slice(0, boundary))
    buffer = buffer.slice(boundary + 1)
    const task = pending.get(event.id)
    if (task) {
      pending.delete(event.id)
      if (event.error) task.reject(Error(event.error.message))
      else task.resolve(event.result)
    }
    if (event.method === 'Inspector.targetCrashed' || event.method === 'Target.targetCrashed') {
      fail(Error('Browser target crashed'))
    }
  }
})

function sampleMemory() {
  const output = execFileSync('ps', ['-axo', 'pid=,ppid=,rss='], { encoding: 'utf8' })
  const processes = output.trim().split('\n').map(row => row.trim().split(/\s+/).map(Number))
  const tree = new Set([browser.pid])
  for (let previousSize = 0; previousSize !== tree.size;) {
    previousSize = tree.size
    for (const [pid, parent] of processes) if (tree.has(parent)) tree.add(pid)
  }
  const rss = processes.reduce((sum, [pid, , memory]) => sum + (tree.has(pid) ? memory : 0), 0)
  peakRssKiB = Math.max(peakRssKiB, rss)
}

const record = row => appendFile(output, JSON.stringify(row) + '\n')
let timer
try {
  const { product } = await send('Browser.getVersion')
  // A static same-origin document keeps Vite HMR out of a long isolated run.
  const lessonPage = demo === 'lesson' || demo === 'wheel-check'
  const path = lessonPage ? '/' : '/package.json'
  const { targetId } = await send('Target.createTarget', { url: origin + path })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
    return result.result.value
  }

  const ready = 'location.pathname === ' + JSON.stringify(path) + ' && document.readyState === "complete"'
  for (let attempt = 0; attempt < 300 && !await evaluate(ready); attempt++) await delay(100)
  if (!await evaluate(ready)) throw Error('Cannot reach Vite at ' + origin)
  const host = { cpu: cpus()[0]?.model, memoryBytes: totalmem(), browser: product }
  await record({ kind: 'run', ...manifest, host, config: { ...config, skip: config.skip.length } })
  timer = setInterval(sampleMemory, 1000)
  const modulePath = lessonPage ? '/benchmarks/lesson.mjs' : '/benchmarks/browser.mjs'
  await evaluate(`
    window.rows = []
    window.finished = false
    import(${JSON.stringify(modulePath)})
      .then(module => module.${demo === 'wheel-check' ? 'checkWheel' : 'run'}(${JSON.stringify(config)}, row => rows.push(row)))
      .catch(error => window.failure = String(error.stack || error))
      .finally(() => window.finished = true)
    true
  `)
  while (true) {
    const { rows, finished, failure } = await evaluate('({rows: rows.splice(0), finished, failure: window.failure})')
    for (const row of rows) {
      await record({ ...row, peakBrowserRssKiB: peakRssKiB })
      console.log(key, row.id || row.kind, Math.round(row.elapsedMs ?? row.cachedStartupMs ?? 0), row.error || '')
    }
    if (failure) throw Error(failure)
    if (finished) break
    await delay(250)
  }
} catch (error) {
  await record({ kind: 'failure', error: String(error), peakBrowserRssKiB: peakRssKiB })
  throw error
} finally {
  clearInterval(timer)
  if (browser.pid && browser.exitCode === null && !browser.signalCode) {
    const exited = new Promise(resolve => browser.once('exit', resolve))
    browser.kill()
    await exited
  }
  await rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
