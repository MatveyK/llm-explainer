import { createAuthorGenerator } from './authorGeneration'
import { predictionResource, qwenTokenizerResource, runPredictionInference } from './predictionModel'
import { loadTransformers } from './transformersRuntime'

export const generateAuthorReply = createAuthorGenerator({
  loadTokenizer: qwenTokenizerResource.load,
  loadResources: predictionResource.load,
  runExclusive: runPredictionInference,
  loadStreaming: loadTransformers,
})
