import type { QwenBackend } from './qwenWorkerProtocol'

export const QWEN_MODEL_ID = 'onnx-community/Qwen3-1.7B-ONNX'

type Gpu = { requestAdapter: (options: { powerPreference: 'high-performance' }) => Promise<{ features: { has: (feature: string) => boolean } } | null> }

export async function selectQwenBackend(gpu?: Gpu, forceCpu = false): Promise<QwenBackend> {
  if (!forceCpu && gpu) {
    try {
      const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' })
      if (adapter?.features.has('shader-f16')) return { device: 'webgpu', dtype: 'q4f16' }
    } catch { /* Restricted or unavailable adapters use the existing CPU model. */ }
  }
  return { device: 'wasm', dtype: 'q8' }
}

export function graphOptions(backend: QwenBackend, profile?: { dtype: 'q8' | 'q4'; explicitName?: string }) {
  if (backend.device === 'wasm' && profile?.explicitName) {
    return { device: backend.device, dtype: 'fp32' as const, model_file_name: profile.explicitName, use_external_data_format: true }
  }
  return { ...backend, dtype: backend.device === 'wasm' ? profile?.dtype ?? backend.dtype : backend.dtype }
}
