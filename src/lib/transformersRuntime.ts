import { getInferenceThreads } from './inferenceThreads'

// Keep the embedding/attention demos' ONNX work off the UI thread.
export async function loadTransformers() {
  const runtime = await import('@huggingface/transformers')
  if (runtime.env.backends.onnx?.wasm) {
    runtime.env.backends.onnx.wasm.proxy = true
    runtime.env.backends.onnx.wasm.numThreads = getInferenceThreads(navigator.hardwareConcurrency, globalThis.crossOriginIsolated)
  }
  return runtime
}
