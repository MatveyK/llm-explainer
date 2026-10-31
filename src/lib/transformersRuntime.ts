// Configure every loader before it creates a session. The WASM proxy keeps
// longer author prompts off the UI thread so Stop and language changes work.
export async function loadTransformers() {
  const runtime = await import('@huggingface/transformers')
  if (runtime.env.backends.onnx?.wasm) {
    runtime.env.backends.onnx.wasm.proxy = true
  }
  return runtime
}
