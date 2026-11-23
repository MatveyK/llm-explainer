export type ModelProfile = {
  repo: string
  revision: string
  dtype: 'q4' | 'q8'
  explicitName?: string
}

const base = { repo: 'onnx-community/Qwen2.5-0.5B', revision: 'bae5ceaee026f0d0592858b2bd27645a06f19c42' }
const instruct = { repo: 'onnx-community/Qwen2.5-0.5B-Instruct', revision: '22942cb7d7ba4cc81bb4673549ca4d4614469b5e' }

export const modelProfiles: Record<string, ModelProfile> = {
  base: { ...base, dtype: 'q8' },
  baseQ4: { ...base, dtype: 'q4' },
  instruct: { ...instruct, dtype: 'q8' },
  instructQ4: { ...instruct, dtype: 'q4' },
  liquid: { repo: 'onnx-community/LFM2.5-350M-ONNX', revision: '7dd4999565b0342c381ba90a3d8fc467d6df19c4', dtype: 'q8' },
  liquidCpu: { repo: 'LiquidAI/LFM2.5-350M-ONNX', revision: 'd11593fd9eb408e322667926656598896c2d5ff9', dtype: 'q8', explicitName: 'model_q8' },
  qwen06: { repo: 'onnx-community/Qwen3-0.6B-ONNX', revision: '79346d370dfae34801d26993fda9ae2372900fd0', dtype: 'q8' },
  baseline: { repo: 'onnx-community/Qwen3-1.7B-ONNX', revision: '3231b522c6e703b2f9b3cd8ea27426a1289a02f2', dtype: 'q8' },
}
