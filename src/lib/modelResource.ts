export type ModelLoadState = 'idle' | 'loading' | 'ready' | 'failed'

export type ModelResource<T> = {
  load: () => Promise<T>
  getStatus: () => ModelLoadState
  subscribe: (listener: () => void) => () => void
}

// Keep resources outside React so remounts and simultaneous consumers share work.
export function createModelResource<T>(loader: () => Promise<T>): ModelResource<T> {
  let promise: Promise<T> | undefined
  let status: ModelLoadState = 'idle'
  const listeners = new Set<() => void>()

  function setStatus(nextStatus: ModelLoadState) {
    status = nextStatus
    listeners.forEach((listener) => listener())
  }

  return {
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    load() {
      if (promise) return promise

      // Assign before notifying subscribers, and catch synchronous loader errors too.
      promise = Promise.resolve().then(loader).then(
        (value) => {
          setStatus('ready')
          return value
        },
        (error: unknown) => {
          promise = undefined
          setStatus('failed')
          throw error
        },
      )
      setStatus('loading')
      return promise
    },
  }
}
