import { modelLoadQueue, queuedResource } from './modelLoadQueue'
import { createGenerationSessions } from './inferenceQueue'
import { createModelResource } from './modelResource'
import { createQwenWorkerClient } from './qwenWorkerClient'
import { QWEN_MODEL_ID } from './qwenBackend'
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

const wheelModel = (import.meta.env.DEV && import.meta.env.VITE_PREDICTION_MODEL) || 'instructQ4'
export const wheelUsesInstruction = wheelModel === 'instructQ4' || wheelModel.startsWith('/.cache/demo-benchmark/instructQ4/')

export const authorModel = (import.meta.env.DEV && import.meta.env.VITE_AUTHOR_MODEL) || QWEN_MODEL_ID
// Use the same backend policy when staging weights and creating the worker.
export function cpuOnly(model: string) {
  return (wheelUsesInstruction && model === wheelModel)
    || (import.meta.env.DEV && import.meta.env.VITE_FORCE_CPU === '1')
}

export const generationSessions = createGenerationSessions({
  prediction: wheelModel,
  author: authorModel,
}, model => {
  const key = model === wheelModel ? 'prediction' : 'author'
  return createQwenWorkerClient(
    () => new Worker(new URL('./qwen.worker.ts', import.meta.url), { type: 'module' }),
    model,
    cpuOnly(model),
    (load, signal) => modelLoadQueue.request({ key, load }, signal),
  )
}, modelLoadQueue.request)

export const predictionResource = generationSessions.resource('prediction')
export const authorResource = generationSessions.resource('author')

export function predictNextTokens(prompt: string, temperature: number, signal?: AbortSignal, onReady?: () => void, instruction?: string) {
  return generationSessions.run('prediction', signal, client => {
    onReady?.()
    return client.predict(prompt, temperature, signal, instruction)
  })
}

// The lightweight tokenization-only demo stays independent of model loading.
// Preserve the tokenization lesson's vocabulary when the generation models change.
export const qwenTokenizerResource = queuedResource('tokenizer', createModelResource(async () => {
  const { AutoTokenizer } = await loadTransformers()
  return AutoTokenizer.from_pretrained(QWEN_MODEL_ID)
}))

if (import.meta.hot) import.meta.hot.dispose(() => generationSessions.dispose())
