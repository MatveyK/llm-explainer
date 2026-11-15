import type { ModelResource } from './modelResource'

// Native runtimes can briefly hold both downloaded weights and their initialized
// model. Starting them one at a time avoids multiplying that peak at startup.
export function createPreloadQueue(yieldToPage = () => new Promise<void>((resolve) => setTimeout(resolve, 0))) {
  let tail: Promise<unknown> = Promise.resolve()
  const pending = new Map<ModelResource<unknown>, Promise<unknown>>()

  return function preload<T>(resource: ModelResource<T>): Promise<T> {
    const existing = pending.get(resource)
    if (existing) return existing as Promise<T>
    const next = tail.then(yieldToPage).then(() => resource.load())
    pending.set(resource, next)
    tail = next.then(
      () => { pending.delete(resource) },
      () => { pending.delete(resource) },
    )
    return next
  }
}
