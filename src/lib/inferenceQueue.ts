import type { LoadStep } from './modelLoadQueue'
import type { ModelLoadState } from './modelResource'

export function createInferenceQueue() {
  let tail: Promise<unknown> = Promise.resolve()

  return function runExclusive<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    const result = tail.then(async () => {
      signal?.throwIfAborted()
      const value = await task()
      signal?.throwIfAborted()
      return value
    })
    // A failed or cancelled request must not poison the next request.
    tail = result.catch(() => undefined)
    return result
  }
}

type WorkerClient = { load: () => Promise<unknown>; dispose: () => void }
type Demo = 'prediction' | 'author'

export function createGenerationSessions<T extends WorkerClient>(models: Record<Demo, string>, create: (id: string) => T,
  schedule: (step: LoadStep, signal?: AbortSignal) => Promise<unknown> = step => step.load(),
) {
  const queue = createInferenceQueue()
  let resident: { model: string; client: T } | undefined
  const status: Record<Demo, ModelLoadState> = { prediction: 'idle', author: 'idle' }
  const listeners = new Set<() => void>()

  function setStatus(demo: Demo, value: ModelLoadState) {
    if (status[demo] === value) return
    status[demo] = value
    for (const listener of listeners) listener()
  }

  function dispose() {
    resident?.client.dispose()
    resident = undefined
    setStatus('prediction', 'idle')
    setStatus('author', 'idle')
  }

  function resource(demo: Demo) {
    return {
      getStatus: () => status[demo],
      subscribe(listener: () => void) {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    }
  }

  async function initialize(demo: Demo, signal?: AbortSignal) {
    signal?.throwIfAborted()
    const model = models[demo]
    if (resident?.model !== model) {
      dispose()
      resident = { model, client: create(model) }
    }
    const { client } = resident
    signal?.addEventListener('abort', dispose, { once: true })
    try {
      setStatus(demo, 'loading')
      signal?.throwIfAborted()
      await client.load()
      signal?.throwIfAborted()
      setStatus(demo, 'ready')
    } catch (cause) {
      signal?.throwIfAborted()
      setStatus(demo, 'failed')
      throw Object.assign(new Error('load-failed'), { cause })
    } finally {
      signal?.removeEventListener('abort', dispose)
    }
  }

  function run<R>(demo: Demo, signal: AbortSignal | undefined, task: (client: T) => Promise<R>, onLoad?: () => void) {
    return queue(async () => {
      if (status[demo] !== 'ready') {
        onLoad?.()
        await schedule({ key: demo, load: () => initialize(demo, signal) }, signal)
      }
      signal?.throwIfAborted()
      return task(resident!.client)
    }, signal)
  }

  function prepare(demo: Demo, signal: AbortSignal) {
    return queue(async () => {
      if (status[demo] === 'ready') return
      // Cancel a queued warm-up on exit. Once initialization starts, Generate can reuse it.
      await schedule({ key: demo, load: () => initialize(demo) }, signal)
    }, signal)
  }

  const wheelPreload: LoadStep = {
    key: 'prediction',
    needed: () => !resident,
    load: () => initialize('prediction'),
  }
  return { run, prepare, resource, dispose, wheelPreload }
}
