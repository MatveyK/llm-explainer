import type { AuthorRequest, GenerationMetrics } from './authorGeneration'
import type { InferenceBackend } from './inferenceWorkerProtocol'
import { authorResource, authorWorker } from './predictionModel'

export async function generateAuthorReply(request: AuthorRequest & {
  onPerformance?: (metrics: GenerationMetrics, backend: InferenceBackend) => void
}) {
  request.signal.throwIfAborted()
  if (!request.prompt.trim()) throw new Error('empty-prompt')
  request.onStage?.('loading')
  try { await authorResource.load() }
  catch { request.signal.throwIfAborted(); throw new Error('load-failed') }
  request.signal.throwIfAborted()
  return authorWorker.generate(request, (metrics, backend) => {
    request.onMetrics?.(metrics)
    request.onPerformance?.(metrics, backend)
  })
}
