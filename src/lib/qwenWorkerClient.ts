import { createLoadState } from './modelResource.ts'
import type { AuthorRequest, GenerationMetrics } from './authorGeneration'
import type { PredictionOption } from './predictionOptions'
import type { QwenBackend, WorkerCommand, WorkerEvent, WorkerRequest, WorkerResult } from './qwenWorkerProtocol'

type WorkerPort = {
  postMessage: (message: WorkerRequest) => void
  terminate: () => void
  onmessage: ((event: MessageEvent<WorkerEvent>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  onmessageerror: ((event: MessageEvent) => void) | null
}
type Callbacks = Pick<AuthorRequest, 'onText' | 'onStage'> & {
  onMetrics?: (metrics: GenerationMetrics, backend: QwenBackend) => void
}
type Pending = {
  resolve: (value: WorkerResult) => void
  reject: (error: Error) => void
  cleanup: () => void
  callbacks?: Callbacks
}

// Only plain data crosses this boundary. Model weights, GPU tensors and the
// shared inference queue stay in one worker for both demos.
export function createQwenWorkerClient(createWorker: () => WorkerPort) {
  const state = createLoadState()
  let worker: WorkerPort | undefined
  let ready: Promise<QwenBackend> | undefined
  let forceCpu = false
  let nextId = 0
  const pending = new Map<number, Pending>()

  function reset(error: Error, status: 'idle' | 'failed' = 'failed') {
    worker?.terminate()
    worker = undefined
    ready = undefined
    for (const request of pending.values()) {
      request.cleanup()
      request.reject(error)
    }
    pending.clear()
    state.setStatus(status)
  }

  function getWorker() {
    if (worker) return worker
    const instance = createWorker()
    worker = instance
    instance.onmessage = ({ data }) => {
      if (worker !== instance) return
      const request = pending.get(data.id)
      if (!request) return // Cancelled requests cannot publish stale output.
      if (data.type === 'progress') state.report(data.progress)
      else if (data.type === 'text') request.callbacks?.onText(data.text)
      else if (data.type === 'stage') request.callbacks?.onStage?.(data.stage)
      else if (data.type === 'metrics') request.callbacks?.onMetrics?.(data.metrics, data.backend)
      else {
        pending.delete(data.id)
        request.cleanup()
        if (data.type === 'result') request.resolve(data.value)
        else request.reject(Object.assign(new Error(data.message), { name: data.name, retryOnCpu: data.retryOnCpu }))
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
    if (!forceCpu) {
      forceCpu = true
      // Release the failed GPU session and its WASM heap before loading q8.
      reset(error instanceof Error ? error : new Error('gpu-failed'), 'idle')
    }
  }

  function canRetry(error: unknown): boolean {
    return error instanceof Error && 'retryOnCpu' in error && error.retryOnCpu === true
  }

  function load(): Promise<QwenBackend> {
    if (ready) return ready
    const attempt = (async () => {
      try { return await send<QwenBackend>({ type: 'load', forceCpu }) }
      catch (error) {
        if (!canRetry(error) || forceCpu) throw error
        fallBack(error)
        return load()
      }
    })()
    ready = attempt
    state.setStatus('loading')
    void attempt.then(
      () => { if (ready === attempt) state.setStatus('ready') },
      () => {
        if (ready === attempt) {
          ready = undefined
          state.setStatus('failed')
        }
      },
    )
    return attempt
  }

  async function run<T extends WorkerResult>(command: WorkerCommand, signal?: AbortSignal, callbacks?: Callbacks): Promise<T> {
    signal?.throwIfAborted()
    await load()
    signal?.throwIfAborted()
    try { return await send<T>(command, signal, callbacks) }
    catch (error) {
      signal?.throwIfAborted()
      if (!canRetry(error)) throw error
      fallBack(error)
      callbacks?.onText('')
      callbacks?.onStage?.('loading')
      await load()
      signal?.throwIfAborted()
      return send<T>(command, signal, callbacks)
    }
  }

  return {
    resource: { load, getStatus: state.getStatus, getProgress: state.getProgress, subscribe: state.subscribe },
    load,
    predict: (prompt: string, temperature: number, signal?: AbortSignal) => run<PredictionOption[]>({ type: 'predict', prompt, temperature }, signal),
    generate: (request: AuthorRequest, onMetrics?: Callbacks['onMetrics']) => run<string>(
      { type: 'generate', locale: request.locale, prompt: request.prompt }, request.signal,
      { onText: request.onText, onStage: request.onStage, onMetrics },
    ),
    dispose: () => reset(new DOMException('Aborted', 'AbortError'), 'idle'),
  }
}
