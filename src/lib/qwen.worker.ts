import { createAuthorGenerator } from './authorGeneration'
import { createInferenceQueue } from './inferenceQueue'
import { createModelResource } from './modelResource'
import { modelProfiles } from './modelProfiles'
import { getRealPredictions } from './predictionOptions'
import { QWEN_MODEL_ID, selectQwenBackend } from './qwenBackend'
import type { CausalModelLike, ModelResources, TokenizerLike } from './predictionModel'
import type { QwenBackend, WorkerEvent, WorkerRequest } from './qwenWorkerProtocol'

let modelId = QWEN_MODEL_ID
let revision: string | undefined
let forceCpu = false
let cpuFile: { dtype: 'q8' | 'q4'; explicitName?: string } | undefined
let backend: QwenBackend = { device: 'wasm', dtype: 'q8' }
const requests = new Map<number, AbortController>()
const runExclusive = createInferenceQueue()
const post = (message: WorkerEvent) => self.postMessage(message)

const runtime = createModelResource(async () => {
  const transformers = await import('@huggingface/transformers')
  // Tokenizer file discovery in Transformers.js 4.3 also probes the default revision.
  // Each worker owns one model, so keep those lookups on its cached revision too.
  if (revision) transformers.env.remotePathTemplate = '{model}/resolve/' + revision + '/'
  // This worker owns the entire generation loop. Keeping ONNX's proxy off
  // lets Transformers.js retain the attention cache in GPU memory.
  if (transformers.env.backends.onnx.wasm) transformers.env.backends.onnx.wasm.proxy = false
  if (import.meta.env.DEV && modelId.startsWith('/.cache/demo-benchmark/')) {
    const { configureLocalModel } = await import('./benchmarkModel')
    cpuFile = await configureLocalModel(transformers.env, modelId)
  }
  return transformers
})
const tokenizerResource = createModelResource(async () => {
  const { AutoTokenizer } = await runtime.load()
  return await AutoTokenizer.from_pretrained(modelId, { revision }) as TokenizerLike
})
const modelResource = createModelResource(async () => {
  const { AutoModelForCausalLM } = await runtime.load()
  backend = await selectQwenBackend(navigator.gpu, forceCpu)
  if (backend.device === 'wasm' && cpuFile) backend = { device: 'wasm', dtype: cpuFile.dtype }
  try {
    const model = await AutoModelForCausalLM.from_pretrained(modelId, {
      ...backend,
      revision,
      // An explicit graph filename already contains its quantization suffix.
      ...(backend.device === 'wasm' && cpuFile?.explicitName
        ? { model_file_name: cpuFile.explicitName, dtype: 'fp32' as const, use_external_data_format: true } : {}),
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
      const selection = message.modelId ?? QWEN_MODEL_ID
      const profile = modelProfiles[selection]
      modelId = profile?.repo ?? selection
      revision = profile?.revision
      cpuFile = profile
      forceCpu = message.forceCpu
      await resources.load()
      post({ id, type: 'result', value: backend })
    } else if (message.type === 'predict') {
      const loaded = await resources.load()
      const value = await runExclusive(() => getRealPredictions(message.prompt, message.temperature, loaded, message.instruction), signal)
      post({ id, type: 'result', value })
    } else {
      const value = await generate({
        locale: message.locale, prompt: message.prompt, strategy: message.strategy, decoding: message.decoding, signal,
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
