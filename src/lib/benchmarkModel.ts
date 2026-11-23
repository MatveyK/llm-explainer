import type { env } from '@huggingface/transformers'

// Only the local development benchmark uses staged weights and the installed WASM binary.
export async function configureLocalModel(runtime: typeof env, path: string) {
  const response = await fetch(path + '/manifest.json')
  if (!response.ok) throw Error('Missing benchmark manifest for ' + path)
  const manifest: { dtype: 'q8' | 'q4'; files: string[] } = await response.json()
  runtime.allowLocalModels = true
  runtime.allowRemoteModels = false
  runtime.useBrowserCache = false
  runtime.useWasmCache = false
  const wasm = runtime.backends.onnx.wasm
  if (wasm) {
    const base = new URL('/node_modules/onnxruntime-web/dist/', self.location.origin)
    wasm.wasmPaths = {
      wasm: new URL('ort-wasm-simd-threaded.asyncify.wasm', base).href,
      mjs: new URL('ort-wasm-simd-threaded.asyncify.mjs', base).href,
    }
  }
  // The publisher's model_q8 has a float Gather that runs in WASM.
  return { dtype: manifest.dtype, explicitName: manifest.files.includes('onnx/model_q8.onnx') ? 'model_q8' : undefined }
}
