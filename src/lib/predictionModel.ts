import { createModelResource } from './modelResource'

export type TensorLike = {
  data: ArrayLike<number | bigint>
  dims: number[]
  tolist: () => unknown
}

export type TokenizerLike = {
  decode: (
    tokenIds: number[] | bigint[] | TensorLike,
    options?: {
      clean_up_tokenization_spaces?: boolean
      skip_special_tokens?: boolean
    },
  ) => string
  _call: (
    text: string,
    options?: {
      add_special_tokens?: boolean
      max_length?: number
      truncation?: boolean
    },
  ) => Record<string, TensorLike>
}

export type CausalModelLike = {
  forward: (inputs: Record<string, unknown>) => Promise<Record<string, unknown>>
}

export type ModelResources = {
  model: CausalModelLike
  tokenizer: TokenizerLike
}

const MODEL = {
  id: 'onnx-community/Qwen2.5-0.5B',
  dtype: 'q4',
} as const

export const qwenTokenizerResource = createModelResource(async () => {
  const { AutoTokenizer } = await import('@huggingface/transformers')
  return AutoTokenizer.from_pretrained(MODEL.id)
})

// Cache the weights separately: a tokenizer failure must not reload a ready model.
const qwenModelResource = createModelResource(async () => {
  const { AutoModelForCausalLM } = await import('@huggingface/transformers')
  return AutoModelForCausalLM.from_pretrained(MODEL.id, { dtype: MODEL.dtype })
})

export const predictionResource = createModelResource<ModelResources>(async () => {
  const [tokenizer, model] = await Promise.all([
    qwenTokenizerResource.load(),
    qwenModelResource.load(),
  ])
  return { model: model as CausalModelLike, tokenizer: tokenizer as TokenizerLike }
})
