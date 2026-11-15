import type { AuthorBackend } from './authorBackend'
import type { AuthorRequest } from './authorGeneration'
import type { ModelLoadState, ModelResource } from './modelResource'
import type { AuthorWorkerCommand, AuthorWorkerEvent, AuthorWorkerRequest } from './authorWorkerProtocol'

type WorkerPort = {
  postMessage: (message: AuthorWorkerRequest) => void
  terminate: () => void
  onmessage: ((event: MessageEvent<AuthorWorkerEvent>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
  onmessageerror: ((event: MessageEvent) => void) | null
}
type Pending = {
  resolve: (value: AuthorBackend | string) => void
  reject: (error: Error) => void
  cleanup: () => void
  callbacks?: AuthorRequest
}

// The UI only handles small text/status messages. Tokenizer construction,
// GGUF preparation and wllama's nested inference worker belong to this worker.
export function createAuthorWorkerClient(createWorker: () => WorkerPort) {
  let worker: WorkerPort | undefined
  let ready: Promise<AuthorBackend> | undefined
  let loadPending = false
  let disposed = false
  let status: ModelLoadState = 'idle'
  let nextId = 0
  const listeners = new Set<() => void>()
  const pending = new Map<number, Pending>()

  function setStatus(next: ModelLoadState) {
    status = next
    listeners.forEach((listener) => listener())
  }
  function reset(error: Error) {
    worker?.terminate()
    worker = undefined
    ready = undefined
    loadPending = false
    for (const request of pending.values()) {
      request.cleanup()
      request.reject(error)
    }
    pending.clear()
    setStatus(error.name === 'AbortError' ? 'idle' : 'failed')
  }
  function getWorker() {
    if (disposed) throw new DOMException('Aborted', 'AbortError')
    if (worker) return worker
    const instance = createWorker()
    worker = instance
    instance.onmessage = ({ data }) => {
      if (worker !== instance) return
      if (data.type === 'status') {
        if (data.status !== 'ready' && !loadPending) ready = undefined
        setStatus(data.status)
        return
      }
      const request = pending.get(data.id)
      if (!request) return
      if (data.type === 'text') request.callbacks?.onText(data.text)
      else if (data.type === 'stage') request.callbacks?.onStage?.(data.stage)
      else if (data.type === 'metrics') {
        request.callbacks?.onMetrics?.(data.metrics)
        if (!request.callbacks?.signal.aborted) request.callbacks?.onPerformance?.(data.metrics, data.backend)
      } else {
        pending.delete(data.id)
        request.cleanup()
        if (data.type === 'result') request.resolve(data.value)
        else request.reject(Object.assign(new Error(data.message), { name: data.name }))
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
  function send<T extends AuthorBackend | string>(command: AuthorWorkerCommand, callbacks?: AuthorRequest): Promise<T> {
    const signal = callbacks?.signal
    signal?.throwIfAborted()
    const instance = getWorker()
    const id = ++nextId
    return new Promise<AuthorBackend | string>((resolve, reject) => {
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
  const resource: ModelResource<AuthorBackend> = {
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    load() {
      if (ready) return ready
      // Defer worker creation so subscribers see the promise before 'loading'.
      const attempt = Promise.resolve().then(() => send<AuthorBackend>({ type: 'load' }))
      ready = attempt
      loadPending = true
      setStatus('loading')
      void attempt.then(
        () => { if (ready === attempt) loadPending = false },
        () => {
          if (ready === attempt) {
            ready = undefined
            loadPending = false
            setStatus('failed')
          }
        },
      )
      return attempt
    },
  }
  return {
    resource,
    generate(request: AuthorRequest) {
      request.signal.throwIfAborted()
      if (!request.prompt.trim()) return Promise.reject(new Error('empty-prompt'))
      // Cancellation stays responsive even while the worker builds a tokenizer.
      return send<string>({ type: 'generate', locale: request.locale, prompt: request.prompt }, request)
    },
    dispose() {
      disposed = true
      reset(new DOMException('Aborted', 'AbortError'))
    },
  }
}
