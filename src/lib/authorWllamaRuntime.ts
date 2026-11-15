import { Wllama } from '@wllama/wllama'
import wasmUrl from '@wllama/wllama/esm/wasm/wllama.wasm?url'
import compatWasmUrl from '@wllama/wllama-compat/wasm/wllama.wasm?url'
import compatWorker from '@wllama/wllama-compat/wasm/wllama.js?raw'
import { AUTHOR_MODEL_ID, AUTHOR_MODEL_URL, authorRuntimeError } from './authorBackend'
import type { AuthorEngine } from './authorBackend'
import { getInferenceThreads } from './inferenceThreads'

export function createAuthorEngine(): AuthorEngine {
  let gpuRequested = false
  let gpuLoaded = false
  // The capability probe alone does not prove any layers were offloaded.
  const log = (...args: unknown[]) => {
    const match = args.join(' ').match(/offloaded (\d+)\/\d+ layers to GPU/)
    if (match) gpuLoaded = Number(match[1]) > 0
    console.debug('[author/wllama]', ...args)
  }
  const wllama = new Wllama({ default: wasmUrl }, {
    allowOffline: true,
    logger: { debug: log, log, warn: console.warn, error: console.error },
  })
  wllama.setCompat({ wasm: compatWasmUrl, worker: { code: compatWorker } })

  return {
    async load(forceCpu) {
      // Download/cache errors are separate from GPU initialization failures.
      const model = await wllama.modelManager.getModelOrDownload({ url: AUTHOR_MODEL_URL })
      const blobs = await model.open()
      const canUseGpu = wllama.isSupportWebGPU()
        && (wllama.getWorkerResources().compat || 'Suspending' in WebAssembly)
      if (!forceCpu && canUseGpu) {
        try { gpuRequested = !!await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) }
        catch { gpuRequested = false }
      }
      try {
        await wllama.loadModel(blobs, {
          n_ctx: 2048,
          n_parallel: 1,
          n_gpu_layers: gpuRequested ? 99999 : 0,
          n_threads: getInferenceThreads(navigator.hardwareConcurrency, globalThis.crossOriginIsolated),
          warmup: false,
          ctx_shift: false,
          reasoning: false,
          jinja: true,
          default_template_kwargs: { enable_thinking: false },
        })
      } catch (error) { throw authorRuntimeError(error, gpuRequested) }
      return {
        runtime: 'wllama', modelId: AUTHOR_MODEL_ID, quantization: 'Q4_K_M',
        device: gpuLoaded ? 'webgpu' : 'wasm', threads: wllama.getNumThreads(),
      }
    },
    async complete(options) {
      // Exceptions from application callbacks are not GPU failures.
      let callbackError: unknown
      try {
        await wllama.createChatCompletion({ ...options, onData(chunk) {
          try { options.onData(chunk) }
          catch (error) { callbackError = error; throw error }
        } })
      } catch (error) {
        if (callbackError || options.abortSignal?.aborted || (error instanceof Error && error.name === 'AbortError')) throw error
        throw authorRuntimeError(error, gpuLoaded)
      }
    },
    dispose: () => wllama.exit(),
  }
}
