import type { AuthorGenerationStage, AuthorLocale, GenerationMetrics } from './authorGeneration'
import type { AuthorBackend } from './authorBackend'
import type { ModelLoadState } from './modelResource'

export type AuthorWorkerCommand = { type: 'load' } | { type: 'generate'; locale: AuthorLocale; prompt: string }
export type AuthorWorkerRequest = (AuthorWorkerCommand | { type: 'cancel' }) & { id: number }
export type AuthorWorkerEvent =
  | { type: 'status'; status: ModelLoadState }
  | ({ id: number } & (
    | { type: 'result'; value: AuthorBackend | string }
    | { type: 'error'; name: string; message: string }
    | { type: 'text'; text: string }
    | { type: 'stage'; stage: AuthorGenerationStage }
    | { type: 'metrics'; metrics: GenerationMetrics; backend: AuthorBackend }
  ))
