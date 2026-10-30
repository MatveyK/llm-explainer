import { createModelResource } from './modelResource'

export type TensorLike = {
  tolist: () => unknown
}

export type FeatureExtractor = (
  texts: string | string[],
  options?: { normalize?: boolean; pooling?: 'mean' },
) => Promise<TensorLike>

export const EMBEDDING_MODEL_ID = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2'

export const embeddingResource = createModelResource(async () => {
  const { pipeline } = await import('@huggingface/transformers')
  return pipeline('feature-extraction', EMBEDDING_MODEL_ID) as Promise<FeatureExtractor>
})
