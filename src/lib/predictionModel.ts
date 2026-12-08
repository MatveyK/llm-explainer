import { trackModelFiles } from './modelProgress'
import { createModelResource } from './modelResource'
import { createQwenWorkerClient } from './qwenWorkerClient'
import { QWEN_MODEL_ID } from './qwenBackend'
import { loadTransformers } from './transformersRuntime'
import type { PreTrainedModel } from '@huggingface/transformers'

export type TensorLike = {
  data: ArrayLike<number | bigint>
  dims: number[]
  slice: (batch: null, range: [number, null]) => TensorLike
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

export const qwenWorker = createQwenWorkerClient(() => new Worker(
  new URL('./qwen.worker.ts', import.meta.url), { type: 'module' },
))

export const predictionResource = qwenWorker.resource
export const predictNextTokens = qwenWorker.predict

// The lightweight tokenization-only demo stays independent of model loading.
// Its tokenizer files share the browser's download cache with the worker.
export const qwenTokenizerResource = createModelResource(async (report) => {
  const { AutoTokenizer } = await loadTransformers()
  return AutoTokenizer.from_pretrained(QWEN_MODEL_ID, { progress_callback: trackModelFiles(report) })
})

if (import.meta.hot) import.meta.hot.dispose(() => qwenWorker.dispose())
