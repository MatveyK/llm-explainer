import type { DownloadProgress } from './modelProgress'
import type { AuthorGenerationStage, AuthorLocale, GenerationMetrics } from './authorGeneration'
import type { PredictionOption } from './predictionOptions'

export type QwenBackend = { device: 'webgpu'; dtype: 'q4f16' } | { device: 'wasm'; dtype: 'q8' }
export type WorkerCommand =
  | { type: 'load'; forceCpu: boolean }
  | { type: 'predict'; prompt: string; temperature: number }
  | { type: 'generate'; locale: AuthorLocale; prompt: string }
export type WorkerRequest = (WorkerCommand | { type: 'cancel' }) & { id: number }
export type WorkerResult = QwenBackend | PredictionOption[] | string
export type WorkerEvent = { id: number } & (
  | { type: 'progress'; progress: DownloadProgress }
  | { type: 'result'; value: WorkerResult }
  | { type: 'error'; message: string; name: string; retryOnCpu: boolean }
  | { type: 'text'; text: string }
  | { type: 'stage'; stage: AuthorGenerationStage }
  | { type: 'metrics'; metrics: GenerationMetrics; backend: QwenBackend }
)
