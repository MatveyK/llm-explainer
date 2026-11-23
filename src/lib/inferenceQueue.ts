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

export function createGenerationSessions<T extends WorkerClient>(models: Record<Demo, string>, create: (id: string) => T) {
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

  function run<R>(demo: Demo, signal: AbortSignal | undefined, task: (client: T) => Promise<R>, onLoad?: () => void) {
    return queue(async () => {
      const model = models[demo]
      if (resident?.model !== model) {
        dispose()
        resident = { model, client: create(model) }
      }
      const { client } = resident
      const cold = status[demo] !== 'ready'
      // A cancelled cold load can otherwise block the other demo for the whole download.
      const cancelLoad = () => dispose()
      if (cold) signal?.addEventListener('abort', cancelLoad, { once: true })
      try {
        if (cold) {
          setStatus(demo, 'loading')
          onLoad?.()
        }
        signal?.throwIfAborted()
        await client.load()
      } catch (cause) {
        signal?.throwIfAborted()
        setStatus(demo, 'failed')
        throw Object.assign(new Error('load-failed'), { cause })
      } finally {
        signal?.removeEventListener('abort', cancelLoad)
      }
      setStatus(demo, 'ready')
      signal?.throwIfAborted()
      return task(client)
    }, signal)
  }

  return { run, resource, dispose }
}
