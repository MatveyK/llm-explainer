import { trackModelFiles } from './modelProgress'
import { createAuthorGenerator } from './authorGeneration'
import { createInferenceQueue } from './inferenceQueue'
import { createModelResource, observeModelDownloads } from './modelResource'
import { getRealPredictions } from './predictionOptions'
import { QWEN_MODEL_ID, selectQwenBackend } from './qwenBackend'
import type { CausalModelLike, ModelResources, TokenizerLike } from './predictionModel'
import type { QwenBackend, WorkerEvent, WorkerRequest } from './qwenWorkerProtocol'

let forceCpu = false
let backend: QwenBackend = { device: 'wasm', dtype: 'q8' }
const requests = new Map<number, AbortController>()
const runExclusive = createInferenceQueue()
const post = (message: WorkerEvent) => self.postMessage(message)

const runtime = createModelResource(async () => {
  const transformers = await import('@huggingface/transformers')
  // This worker owns the entire generation loop. Keeping ONNX's proxy off
  // lets Transformers.js retain the attention cache in GPU memory.
  if (transformers.env.backends.onnx.wasm) transformers.env.backends.onnx.wasm.proxy = false
  return transformers
})
const tokenizerResource = createModelResource(async (report) => {
  const { AutoTokenizer } = await runtime.load()
  return await AutoTokenizer.from_pretrained(QWEN_MODEL_ID, { progress_callback: trackModelFiles(report) }) as TokenizerLike
})
const modelResource = createModelResource(async (report) => {
  const { AutoModelForCausalLM } = await runtime.load()
  backend = await selectQwenBackend(navigator.gpu, forceCpu)
  try {
    const model = await AutoModelForCausalLM.from_pretrained(QWEN_MODEL_ID, {
      ...backend,
      progress_callback: trackModelFiles(report),
      // ONNX's weight optimizations exceed the WASM initialization budget,
      // even when the resulting session will execute on the GPU.
      session_options: {
        graphOptimizationLevel: 'disabled',
        extra: { session: { disable_prepacking: '1' } },
      },
    })
    const forward = model.forward.bind(model)
    model.forward = async (inputs) => {
      const output = await forward(inputs)
      // WASM can otherwise monopolize this worker's event loop across all
      // tokens. Yield so queued Stop/locale-change messages reach the signal.
      if (backend.device === 'wasm') await new Promise((resolve) => setTimeout(resolve, 0))
      return output
    }
    return model as CausalModelLike
  } catch (error) {
    throw Object.assign(error instanceof Error ? error : new Error(String(error)), { retryOnCpu: backend.device === 'webgpu' })
  }
})
const resources = createModelResource<ModelResources>(async () => {
  const [model, tokenizer] = await Promise.all([modelResource.load(), tokenizerResource.load()])
  return { model, tokenizer }
})
const generate = createAuthorGenerator({
  loadTokenizer: tokenizerResource.load,
  loadResources: resources.load,
  loadStreaming: runtime.load,
  runExclusive,
})

async function handle(message: WorkerRequest) {
  if (message.type === 'cancel') {
    requests.get(message.id)?.abort()
    return
  }
  const { id } = message
  const controller = new AbortController()
  requests.set(id, controller)
  const { signal } = controller
  try {
    if (message.type === 'load') {
      forceCpu = message.forceCpu
      const stop = observeModelDownloads([modelResource, tokenizerResource], progress => {
        if (progress) post({ id, type: 'progress', progress })
      })
      try {
        await resources.load()
      } finally {
        stop()
      }
      post({ id, type: 'result', value: backend })
    } else if (message.type === 'predict') {
      const loaded = await resources.load()
      const value = await runExclusive(() => getRealPredictions(message.prompt, message.temperature, loaded), signal)
      post({ id, type: 'result', value })
    } else {
      const value = await generate({
        locale: message.locale, prompt: message.prompt, signal,
        onText: (text) => post({ id, type: 'text', text }),
        onStage: (stage) => post({ id, type: 'stage', stage }),
        onMetrics: (metrics) => post({ id, type: 'metrics', metrics, backend }),
      })
      post({ id, type: 'result', value })
    }
  } catch (error) {
    const caught = error instanceof Error ? error : new Error(String(error))
    const expected = ['empty-prompt', 'prompt-too-long', 'empty-reply', 'load-failed'].includes(caught.message)
    post({ id, type: 'error', message: caught.message, name: caught.name,
      retryOnCpu: backend.device === 'webgpu' && caught.name !== 'AbortError' && !expected,
    })
  } finally { requests.delete(id) }
}

self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => { void handle(data) }
