import type { AuthorRequest, GenerationMetrics } from './authorGeneration'
import type { QwenBackend } from './qwenWorkerProtocol'
import { waitForAuthorDownload } from './preloadModels'
import { generationSessions } from './predictionModel'

export async function generateAuthorReply(request: AuthorRequest & {
  onPerformance?: (metrics: GenerationMetrics, backend: QwenBackend) => void
}) {
  request.signal.throwIfAborted()
  if (!request.prompt.trim()) throw new Error('empty-prompt')
  request.onStage?.('waiting')
  await waitForAuthorDownload(request.signal)
  return generationSessions.run('author', request.signal, client => client.generate(request, (metrics, backend) => {
    request.onMetrics?.(metrics)
    request.onPerformance?.(metrics, backend)
  }), () => request.onStage?.('loading'))
}
