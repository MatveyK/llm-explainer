import type { AuthorRequest, GenerationMetrics } from './authorGeneration'
import type { QwenBackend } from './qwenWorkerProtocol'
import { predictionResource, qwenWorker } from './predictionModel'

export async function generateAuthorReply(request: AuthorRequest & {
  onPerformance?: (metrics: GenerationMetrics, backend: QwenBackend) => void
}) {
  request.signal.throwIfAborted()
  if (!request.prompt.trim()) throw new Error('empty-prompt')
  request.onStage?.('loading')
  try { await predictionResource.load() }
  catch { request.signal.throwIfAborted(); throw new Error('load-failed') }
  request.signal.throwIfAborted()
  return qwenWorker.generate(request, (metrics, backend) => {
    request.onMetrics?.(metrics)
    request.onPerformance?.(metrics, backend)
  })
}
