import type { PredictionOption } from './predictionOptions'

export type QwenBackend = { device: 'webgpu'; dtype: 'q4f16' } | { device: 'wasm'; dtype: 'q8' }
export type WorkerCommand =
  | { type: 'load'; forceCpu: boolean }
  | { type: 'predict'; prompt: string; temperature: number }
export type WorkerRequest = (WorkerCommand | { type: 'cancel' }) & { id: number }
export type WorkerResult = QwenBackend | PredictionOption[]
export type WorkerEvent = { id: number } & (
  | { type: 'result'; value: WorkerResult }
  | { type: 'error'; message: string; name: string; retryOnCpu: boolean }
)
