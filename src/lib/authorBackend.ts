import { createModelResource } from './modelResource.ts'
import type { ChatCompletionChunk, ChatCompletionParams } from '@wllama/wllama'

export const AUTHOR_MODEL_ID = 'lmstudio-community/Qwen3.5-2B-GGUF'
export const AUTHOR_MODEL_URL = `https://huggingface.co/${AUTHOR_MODEL_ID}/resolve/main/Qwen3.5-2B-Q4_K_M.gguf`
export const AUTHOR_TOKENIZER_ID = 'Qwen/Qwen3.5-2B'

export type AuthorBackend = {
  runtime: 'wllama'
  modelId: string
  quantization: 'Q4_K_M'
  device: 'webgpu' | 'wasm'
  threads: number
}

// llama-server's wire names differ from the older SamplingParams aliases
// still exposed by wllama. These are forwarded unchanged to llama.cpp.
export type AuthorCompletionOptions = ChatCompletionParams & {
  stream: true
  repeat_penalty: number
  repeat_last_n: number
  onData: (chunk: ChatCompletionChunk) => void
}

export type AuthorEngine = {
  load: (forceCpu: boolean) => Promise<AuthorBackend>
  complete: (options: AuthorCompletionOptions) => Promise<void>
  dispose: () => Promise<void>
}
export type AuthorSession = { engine: AuthorEngine; backend: AuthorBackend }

export function authorRuntimeError(error: unknown, retryOnCpu: boolean) {
  return Object.assign(error instanceof Error ? error : new Error(String(error)), {
    authorRuntimeFailure: true, retryOnCpu,
  })
}

function isRuntimeFailure(error: unknown): error is Error & { retryOnCpu: boolean } {
  return error instanceof Error && error.name !== 'AbortError'
    && 'authorRuntimeFailure' in error && error.authorRuntimeFailure === true
}

export function createAuthorBackend(createEngine: () => Promise<AuthorEngine>) {
  let forceCpu = false
  let disposed = false
  let current: AuthorSession | undefined

  const resource = createModelResource<AuthorSession>(async () => {
    while (!disposed) {
      const engine = await createEngine()
      try {
        if (disposed) throw new DOMException('Aborted', 'AbortError')
        const backend = await engine.load(forceCpu)
        if (disposed) throw new DOMException('Aborted', 'AbortError')
        current = { engine, backend }
        return current
      } catch (error) {
        await engine.dispose()
        if (!disposed && !forceCpu && isRuntimeFailure(error) && error.retryOnCpu) {
          forceCpu = true
          continue
        }
        throw error
      }
    }
    throw new DOMException('Aborted', 'AbortError')
  })

  return {
    resource,
    // Called inside the author queue, after the failed stream has settled.
    async recover(session: AuthorSession, error: unknown) {
      if (!isRuntimeFailure(error) || session !== current || disposed) return false
      const retry = !forceCpu && session.backend.device === 'webgpu' && error.retryOnCpu
      if (retry) forceCpu = true
      current = undefined
      try { await session.engine.dispose() }
      finally { resource.invalidate() }
      return retry
    },
    async dispose() {
      disposed = true
      resource.invalidate()
      const session = current
      current = undefined
      await session?.engine.dispose()
    },
  }
}
