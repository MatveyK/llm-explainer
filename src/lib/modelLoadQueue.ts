import type { ModelResource } from './modelResource'

export type LoadKey = 'prediction' | 'tokenizer' | 'embedding' | 'attention-en' | 'attention-fr' | 'author-files' | 'author'
export type LoadStep = { key: LoadKey; load: () => Promise<unknown>; needed?: () => boolean }

export function createModelLoadQueue() {
  type Job = { step: LoadStep; promise: Promise<void>; resolve: () => void; reject: (reason: unknown) => void }
  let active: Job | undefined
  let background: readonly LoadStep[] = []
  const attempted = new Set<LoadKey>()
  const waiting = new Map<LoadKey, Job>()
  const listeners = new Set<() => void>()

  function jobFor(step: LoadStep): Job {
    let resolve!: () => void
    let reject!: (reason: unknown) => void
    const promise = new Promise<void>((ok, fail) => { resolve = ok; reject = fail })
    return { step, promise, resolve, reject }
  }

  function advance() {
    if (active) return
    let job = waiting.values().next().value
    if (job) waiting.delete(job.step.key)
    else {
      const next = background.find(step => !attempted.has(step.key) && (step.needed?.() ?? true))
      if (!next) return
      job = jobFor(next)
      // A failed background stage is retried when its demo is used.
      void job.promise.catch(() => {})
    }
    const current = job
    active = current
    attempted.add(current.step.key)
    for (const listener of listeners) listener()
    function finish() {
      active = undefined
      advance()
      if (!active) for (const listener of listeners) listener()
    }
    void Promise.resolve().then(current.step.load).then(
      () => { current.resolve(); finish() },
      error => { current.reject(error); finish() },
    )
  }

  function request(step: LoadStep, signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted()
    const shared = active?.step.key === step.key ? active : waiting.get(step.key)
    const job = shared ?? jobFor(step)
    if (!shared) {
      waiting.set(step.key, job)
      advance()
    }
    if (!signal) return job.promise
    return new Promise((resolve, reject) => {
      const abort = () => {
        if (!shared && waiting.get(step.key) === job) {
          waiting.delete(step.key)
          job.reject(signal.reason)
        }
        reject(signal.reason)
      }
      signal.addEventListener('abort', abort, { once: true })
      job.promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
      if (signal.aborted) abort()
    })
  }

  return {
    request,
    setBackground(steps: readonly LoadStep[]) { background = steps; advance() },
    getActive: () => active?.step.key,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
  }
}

export const modelLoadQueue = createModelLoadQueue()

export function queuedResource<T>(key: LoadKey, resource: ModelResource<T>) {
  const step = { key, load: resource.load }
  return {
    ...resource, step,
    async load() {
      if (resource.getStatus() !== 'ready') await modelLoadQueue.request(step)
      return resource.load()
    },
  }
}
