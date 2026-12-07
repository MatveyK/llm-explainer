import { createAuthorGenerator } from './authorGeneration'
import { createInferenceQueue } from './inferenceQueue'
import { createModelResource } from './modelResource'
import { getRealPredictions } from './predictionOptions'
import { CPU_BACKEND, MODEL_IDS, getInferenceFallback, selectInferenceBackend } from './inferenceBackend'
import type { CausalModelLike, ModelResources, TokenizerLike } from './predictionModel'
import type { CpuProfile, InferenceBackend, InferenceTask, WorkerEvent, WorkerRequest } from './inferenceWorkerProtocol'

let task: InferenceTask
let cpuProfile: CpuProfile | undefined
let backend: InferenceBackend = CPU_BACKEND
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
const tokenizerResource = createModelResource(async () => {
  const { AutoTokenizer } = await runtime.load()
  return await AutoTokenizer.from_pretrained(MODEL_IDS[task]) as TokenizerLike
})
const modelResource = createModelResource(async () => {
  const { AutoModelForCausalLM } = await runtime.load()
  backend = await selectInferenceBackend(task, navigator.gpu, cpuProfile)
  const model = await AutoModelForCausalLM.from_pretrained(MODEL_IDS[task], backend)
  const forward = model.forward.bind(model)
  model.forward = async (inputs) => {
    const output = await forward(inputs)
    // WASM can otherwise monopolize this worker's event loop across all
    // tokens. Yield so queued Stop/locale-change messages reach the signal.
    if (backend.device === 'wasm') await new Promise((resolve) => setTimeout(resolve, 0))
    return output
  }
  return model as CausalModelLike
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
      task = message.task
      cpuProfile = message.cpuProfile
      await resources.load()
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
      retryWith: caught.name === 'AbortError' || expected ? undefined : getInferenceFallback(backend, caught),
    })
  } finally { requests.delete(id) }
}

self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => { void handle(data) }
