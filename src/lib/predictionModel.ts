import { createModelResource } from './modelResource'
import { createInferenceQueue } from './inferenceQueue'
import { loadTransformers } from './transformersRuntime'
import type { PreTrainedModel } from '@huggingface/transformers'

export type TensorLike = {
  data: ArrayLike<number | bigint>
  dims: number[]
  tolist: () => unknown
}

export type TokenizerLike = {
  apply_chat_template: (
    messages: ChatMessage[],
    options: { tokenize: false; add_generation_prompt: true; enable_thinking: false },
  ) => string
  decode: (
    tokenIds: number[] | bigint[],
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

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export type CausalModelLike = {
  forward: (inputs: Record<string, unknown>) => Promise<Record<string, unknown>>
  generate: (options: Parameters<PreTrainedModel['generate']>[0]) => Promise<unknown>
}

export type ModelResources = {
  model: CausalModelLike
  tokenizer: TokenizerLike
}

const MODEL = {
  id: 'onnx-community/Qwen3-1.7B-ONNX',
  // Keep CPU weight storage quantized to fit the browser's memory budget.
  dtype: 'q8',
} as const

export const runPredictionInference = createInferenceQueue()

export const qwenTokenizerResource = createModelResource(async () => {
  const { AutoTokenizer } = await loadTransformers()
  return AutoTokenizer.from_pretrained(MODEL.id)
})

// Cache the weights separately: a tokenizer failure must not reload a ready model.
const qwenModelResource = createModelResource(async () => {
  const { AutoModelForCausalLM } = await loadTransformers()
  return AutoModelForCausalLM.from_pretrained(MODEL.id, {
    dtype: MODEL.dtype,
    // The default weight optimizations exceed the WASM memory budget for this
    // model. Disable them so it can load alongside the other chapter models.
    session_options: {
      graphOptimizationLevel: 'disabled',
      extra: { session: { disable_prepacking: '1' } },
    },
  })
})

export const predictionResource = createModelResource<ModelResources>(async () => {
  const [tokenizer, model] = await Promise.all([
    qwenTokenizerResource.load(),
    qwenModelResource.load(),
  ])
  return { model: model as CausalModelLike, tokenizer: tokenizer as TokenizerLike }
})
