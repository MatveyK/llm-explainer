import type { AuthorGenerationStage, AuthorLocale, GenerationMetrics } from './authorGeneration'
import type { PredictionOption } from './predictionOptions'

export type InferenceTask = 'prediction' | 'author'
export type CpuProfile = 'default' | 'compact'
export type InferenceBackend =
  | { device: 'webgpu'; dtype: 'q4f16' | 'q4' }
  | { device: 'wasm'; dtype: 'fp16' | 'q8' }
  | { device: 'wasm'; dtype: 'fp32'; model_file_name: 'model_q4f32' }
export type WorkerCommand =
  | { type: 'load'; task: InferenceTask; cpuProfile?: CpuProfile }
  | { type: 'predict'; prompt: string; temperature: number }
  | { type: 'generate'; locale: AuthorLocale; prompt: string }
export type WorkerRequest = (WorkerCommand | { type: 'cancel' }) & { id: number }
export type WorkerResult = InferenceBackend | PredictionOption[] | string
export type WorkerEvent = { id: number } & (
  | { type: 'result'; value: WorkerResult }
  | { type: 'error'; message: string; name: string; retryWith?: CpuProfile }
  | { type: 'text'; text: string }
  | { type: 'stage'; stage: AuthorGenerationStage }
  | { type: 'metrics'; metrics: GenerationMetrics; backend: InferenceBackend }
)
