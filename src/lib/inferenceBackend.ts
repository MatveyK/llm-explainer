import type { CpuProfile, InferenceBackend, InferenceTask } from './inferenceWorkerProtocol'

export const MODEL_IDS = {
  prediction: 'onnx-community/Qwen2.5-0.5B-ONNX',
  author: 'LiquidAI/LFM2.5-350M-ONNX',
} as const
// In the browser CPU benchmark, fp16 decoded much faster than the smaller
// 4-bit export for author replies.
export const CPU_BACKEND = { device: 'wasm', dtype: 'fp16' } as const

// The 4-bit CPU export uses WASM-compatible Gather for embeddings. The fp32
// selector keeps Transformers.js from appending a second filename suffix.
const COMPACT_BACKEND = { device: 'wasm', dtype: 'fp32', model_file_name: 'model_q4f32' } as const

type Gpu = { requestAdapter: (options: { powerPreference: 'high-performance' }) => Promise<{ features: { has: (feature: string) => boolean } } | null> }

export async function selectInferenceBackend(task: InferenceTask, gpu?: Gpu, cpuProfile?: CpuProfile): Promise<InferenceBackend> {
  if (task === 'author' && cpuProfile === 'compact') return COMPACT_BACKEND
  if (!cpuProfile && gpu) {
    try {
      const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' })
      if (adapter?.features.has('shader-f16')) return { device: 'webgpu', dtype: 'q4f16' }
      if (adapter && task === 'author') return { device: 'webgpu', dtype: 'q4' }
    } catch { /* A restricted adapter falls back to WASM. */ }
  }
  return task === 'author' ? CPU_BACKEND : { device: 'wasm', dtype: 'q8' }
}

export function getInferenceFallback(backend: InferenceBackend, error: Error): CpuProfile | undefined {
  if (backend.device === 'webgpu') return 'default'
  // Some browsers cannot instantiate the half-precision session or fit its
  // working set. A network failure should retry the same file.
  if (backend.dtype === 'fp16' && (error instanceof RangeError || /memory|allocat|session|kernel|ERROR_CODE|unsupported/i.test(error.message))) {
    return 'compact'
  }
}
