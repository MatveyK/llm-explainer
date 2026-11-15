// Each model owns a queue so its requests cannot overlap during cancellation.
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
