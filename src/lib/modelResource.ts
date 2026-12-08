import { emptyProgress, sumProgress, type DownloadProgress, type ReportProgress } from './modelProgress.ts'

export type ModelLoadState = 'idle' | 'loading' | 'ready' | 'failed'

export type ModelResource<T> = {
  load: () => Promise<T>
  getStatus: () => ModelLoadState
  getProgress: () => DownloadProgress
  subscribe: (listener: () => void) => () => void
}

export function createLoadState() {
  let status: ModelLoadState = 'idle'
  let progress = emptyProgress
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach(listener => listener())

  return {
    getStatus: () => status,
    getProgress: () => progress,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    setStatus(next: ModelLoadState) {
      status = next
      progress = next === 'ready'
        ? { loaded: progress.loaded, total: progress.loaded, downloading: false, unknownSize: false }
        : emptyProgress
      notify()
    },
    report(next: DownloadProgress) {
      if (status !== 'loading') return
      progress = next
      notify()
    },
  }
}

// Keep resources outside React so remounts and simultaneous consumers share work.
export function createModelResource<T>(loader: (report: ReportProgress) => Promise<T>): ModelResource<T> {
  let promise: Promise<T> | undefined
  const state = createLoadState()
  return {
    ...state,
    load() {
      if (promise) return promise

      // Assign before notifying subscribers, and catch synchronous loader errors too.
      const attempt: Promise<T> = Promise.resolve().then(() => loader(progress => {
        if (promise === attempt) state.report(progress)
      })).then(
        (value) => {
          state.setStatus('ready')
          return value
        },
        (error: unknown) => {
          promise = undefined
          state.setStatus('failed')
          throw error
        },
      )
      promise = attempt
      state.setStatus('loading')
      return promise
    },
  }
}

// Keep completed bytes in the total until the last overlapping load settles.
export function observeModelDownloads(resources: ModelResource<unknown>[], report: (progress: DownloadProgress | null) => void) {
  const batch = new Set<ModelResource<unknown>>()
  function update() {
    const loading = resources.filter(resource => resource.getStatus() === 'loading')
    if (!loading.length) {
      batch.clear()
      report(null)
      return
    }
    for (const resource of loading) batch.add(resource)
    report(sumProgress(Array.from(batch, resource => resource.getProgress())))
  }
  const unsubscribe = resources.map(resource => resource.subscribe(update))
  update()
  return () => unsubscribe.forEach(stop => stop())
}
