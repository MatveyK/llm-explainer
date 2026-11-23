import { queuedResource } from './modelLoadQueue'
import { createModelResource } from './modelResource'
import { loadTransformers } from './transformersRuntime'

export type TensorLike = {
  tolist: () => unknown
}

export type FeatureExtractor = (
  texts: string | string[],
  options?: { normalize?: boolean; pooling?: 'mean' },
) => Promise<TensorLike>

export const EMBEDDING_MODEL_ID = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2'

export const embeddingResource = queuedResource('embedding', createModelResource(async () => {
  const { pipeline } = await loadTransformers()
  return pipeline('feature-extraction', EMBEDDING_MODEL_ID) as Promise<FeatureExtractor>
}))
