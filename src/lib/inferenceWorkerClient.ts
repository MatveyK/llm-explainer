import type { AuthorRequest, GenerationMetrics } from './authorGeneration'
import type { PredictionOption } from './predictionOptions'
import type { CpuProfile, InferenceBackend, InferenceTask, WorkerCommand, WorkerEvent, WorkerRequest, WorkerResult } from './inferenceWorkerProtocol'

type WorkerPort = {
  postMessage: (message: WorkerRequest) => void
  terminate: () => void
  onmessage: ((event: MessageEvent<WorkerEvent>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  onmessageerror: ((event: MessageEvent) => void) | null
}
type Callbacks = Pick<AuthorRequest, 'onText' | 'onStage'> & {
  onMetrics?: (metrics: GenerationMetrics, backend: InferenceBackend) => void
}
type Pending = {
  resolve: (value: WorkerResult) => void
  reject: (error: Error) => void
  cleanup: () => void
  callbacks?: Callbacks
}

// Only plain data crosses this boundary. Model weights, GPU tensors and the
// inference queue stay in the worker for this task.
export function createInferenceWorkerClient(task: InferenceTask, createWorker: () => WorkerPort) {
  let worker: WorkerPort | undefined
  let ready: Promise<InferenceBackend> | undefined
  let cpuProfile: CpuProfile | undefined
  let nextId = 0
  const pending = new Map<number, Pending>()

  function reset(error: Error) {
    worker?.terminate()
    worker = undefined
    ready = undefined
    for (const request of pending.values()) {
      request.cleanup()
      request.reject(error)
    }
    pending.clear()
  }

  function getWorker() {
    if (worker) return worker
    const instance = createWorker()
    worker = instance
    instance.onmessage = ({ data }) => {
      if (worker !== instance) return
      const request = pending.get(data.id)
      if (!request) return // Cancelled requests cannot publish stale output.
      if (data.type === 'text') request.callbacks?.onText(data.text)
      else if (data.type === 'stage') request.callbacks?.onStage?.(data.stage)
      else if (data.type === 'metrics') request.callbacks?.onMetrics?.(data.metrics, data.backend)
      else {
        pending.delete(data.id)
        request.cleanup()
        if (data.type === 'result') request.resolve(data.value)
        else request.reject(Object.assign(new Error(data.message), { name: data.name, retryWith: data.retryWith, worker: instance }))
      }
    }
    instance.onerror = (event) => {
      event.preventDefault()
      if (worker === instance) reset(new Error(event.message || 'worker-failed'))
    }
    instance.onmessageerror = () => {
      if (worker === instance) reset(new Error('worker-message-failed'))
    }
    return instance
  }

  function send<T extends WorkerResult>(command: WorkerCommand, signal?: AbortSignal, callbacks?: Callbacks): Promise<T> {
    signal?.throwIfAborted()
    const instance = getWorker()
    const id = ++nextId
    return new Promise<WorkerResult>((resolve, reject) => {
      const abort = () => {
        pending.delete(id)
        signal?.removeEventListener('abort', abort)
        instance.postMessage({ type: 'cancel', id })
        reject(new DOMException('Aborted', 'AbortError'))
      }
      pending.set(id, { resolve, reject, callbacks, cleanup: () => signal?.removeEventListener('abort', abort) })
      signal?.addEventListener('abort', abort, { once: true })
      try { instance.postMessage({ ...command, id }) }
      catch (error) { reset(error instanceof Error ? error : new Error(String(error))) }
    }) as Promise<T>
  }

  function fallBack(error: unknown) {
    if (!(error instanceof Error) || !('retryWith' in error)) return false
    const profile = error.retryWith
    if (profile !== 'default' && profile !== 'compact') return false
    // Concurrent callers rejected by reset() share the replacement worker.
    if ('worker' in error && error.worker === worker) {
      if (cpuProfile === profile) return false
      cpuProfile = profile
      reset(error)
    }
    return true
  }

  function load(): Promise<InferenceBackend> {
    if (ready) return ready
    const attempt = (async () => {
      try { return await send<InferenceBackend>({ type: 'load', task, cpuProfile }) }
      catch (error) {
        if (!fallBack(error)) throw error
        return load()
      }
    })()
    ready = attempt
    void attempt.catch(() => { if (ready === attempt) ready = undefined })
    return attempt
  }

  async function run<T extends WorkerResult>(command: WorkerCommand, signal?: AbortSignal, callbacks?: Callbacks): Promise<T> {
    signal?.throwIfAborted()
    await load()
    signal?.throwIfAborted()
    try { return await send<T>(command, signal, callbacks) }
    catch (error) {
      signal?.throwIfAborted()
      if (!fallBack(error)) throw error
      callbacks?.onText('')
      callbacks?.onStage?.('loading')
      return run<T>(command, signal, callbacks)
    }
  }

  return {
    load,
    predict: (prompt: string, temperature: number, signal?: AbortSignal) => run<PredictionOption[]>({ type: 'predict', prompt, temperature }, signal),
    generate: (request: AuthorRequest, onMetrics?: Callbacks['onMetrics']) => run<string>(
      { type: 'generate', locale: request.locale, prompt: request.prompt }, request.signal,
      { onText: request.onText, onStage: request.onStage, onMetrics },
    ),
    dispose: () => reset(new DOMException('Aborted', 'AbortError')),
  }
}
