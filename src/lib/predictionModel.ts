import { createModelResource } from './modelResource'
import { createInferenceWorkerClient } from './inferenceWorkerClient'
import { MODEL_IDS } from './inferenceBackend'
import { loadTransformers } from './transformersRuntime'
import type { PreTrainedModel } from '@huggingface/transformers'

export type TensorLike = {
  data: ArrayLike<number | bigint>
  dims: number[]
  slice: (batch: null, range: [number, null]) => TensorLike
  tolist: () => unknown
}

export type TokenizerLike = {
  all_special_ids: number[]
  apply_chat_template: (
    messages: ChatMessage[],
    options: { tokenize: false; add_generation_prompt: true },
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

function createWorker() {
  return new Worker(new URL('./inference.worker.ts', import.meta.url), { type: 'module' })
}

const predictionWorker = createInferenceWorkerClient('prediction', createWorker)
export const authorWorker = createInferenceWorkerClient('author', createWorker)
export const predictionResource = createModelResource(predictionWorker.load)
export const authorResource = createModelResource(authorWorker.load)
export const predictNextTokens = predictionWorker.predict

// The tokenization lesson shows the same tokens as the wheel.
export const inferenceTokenizerResource = createModelResource(async () => {
  const { AutoTokenizer } = await loadTransformers()
  return AutoTokenizer.from_pretrained(MODEL_IDS.prediction)
})

if (import.meta.hot) import.meta.hot.dispose(() => {
  predictionWorker.dispose()
  authorWorker.dispose()
})
