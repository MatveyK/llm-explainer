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

// Only plain data crosses this boundary. Model weights and tensors stay in the worker.
export function createQwenWorkerClient(createWorker: () => WorkerPort, modelId?: string, cpuOnly = false,
  scheduleLoad: (load: () => Promise<QwenBackend>, signal?: AbortSignal) => Promise<unknown> = load => load(),
) {
  let worker: WorkerPort | undefined
  let ready: Promise<QwenBackend> | undefined
  let forceCpu = cpuOnly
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
      // Release the failed GPU session and its WASM heap before loading on CPU.
      reset(error instanceof Error ? error : new Error('gpu-failed'))
    }
  }

  function canRetry(error: unknown): boolean {
    return error instanceof Error && 'retryOnCpu' in error && error.retryOnCpu === true
  }

  function load(): Promise<QwenBackend> {
    if (ready) return ready
    const attempt = (async () => {
      try { return await send<QwenBackend>({ type: 'load', forceCpu, modelId }) }
      catch (error) {
        if (!canRetry(error) || forceCpu) throw error
        fallBack(error)
        return load()
      }
    })()
    ready = attempt
    void attempt.catch(() => { if (ready === attempt) ready = undefined })
    return attempt
  }

  async function run<T extends WorkerResult>(command: WorkerCommand, signal?: AbortSignal, callbacks?: Callbacks): Promise<T> {
    signal?.throwIfAborted()
    await (ready ?? scheduleLoad(load, signal))
    signal?.throwIfAborted()
    try { return await send<T>(command, signal, callbacks) }
    catch (error) {
      signal?.throwIfAborted()
      if (!canRetry(error)) throw error
      fallBack(error)
      callbacks?.onText('')
      callbacks?.onStage?.('loading')
      await (ready ?? scheduleLoad(load, signal))
      signal?.throwIfAborted()
      return send<T>(command, signal, callbacks)
    }
  }

  return {
    load,
    predict: (prompt: string, temperature: number, signal?: AbortSignal, instruction?: string) => run<PredictionOption[]>({ type: 'predict', prompt, temperature, instruction }, signal),
    generate: (request: AuthorRequest, onMetrics?: Callbacks['onMetrics']) => run<string>(
      { type: 'generate', locale: request.locale, prompt: request.prompt, strategy: request.strategy, decoding: request.decoding }, request.signal,
      { onText: request.onText, onStage: request.onStage, onMetrics },
    ),
    dispose: () => reset(new DOMException('Aborted', 'AbortError')),
  }
}
