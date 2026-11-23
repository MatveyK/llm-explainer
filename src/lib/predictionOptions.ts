import type { Tensor } from '@huggingface/transformers'
import type { ModelResources } from './predictionModel'


export type PredictionOption = {
  id: string
  // The model's probability after temperature is applied, before wheel rescaling.
  probability: number
  token: string
}

export type WheelOption = PredictionOption & {
  // Probability among the displayed tokens, before enlarging small slices.
  wheelProbability: number
  wheelPercentage: number
  // Visual share used only for slice geometry and its clickable area.
  wheelShare: number
}

const MAX_PROMPT_TOKENS = 96
const MIN_LIST_PROBABILITY = 0.0025
const MAX_WHEEL_OPTIONS = 5
const MIN_WHEEL_SHARE = 0.1

export function getPredictionCandidates(probabilities: readonly number[]) {
  return probabilities
    .map((probability, tokenId) => ({ probability, tokenId }))
    .filter(({ probability }) => Number.isFinite(probability) && probability > 0)
    .sort((a, b) => b.probability - a.probability)
    // Keep every wheel token, plus other tokens above the list's cutoff.
    .filter(({ probability }, index) => index < MAX_WHEEL_OPTIONS || probability >= MIN_LIST_PROBABILITY)
}

export function getWheelOptions(options: readonly PredictionOption[]): WheelOption[] {
  const selected = options
    .filter(({ probability }) => Number.isFinite(probability) && probability > 0)
    .sort((a, b) => b.probability - a.probability)
    .slice(0, MAX_WHEEL_OPTIONS)

  if (!selected.length) return []

  const total = selected.reduce((sum, option) => sum + option.probability, 0)
  const shares = selected.map((option) => option.probability / total)
  const wheelShares = [...shares]
  let remainingShare = 1
  let remainingProbability = total
  // Reserve the minimum for the smallest slices first. Larger slices share
  // the remaining space proportionally, without changing probability labels.
  for (let index = selected.length - 1; index >= 0; index -= 1) {
    const share = index === 0
      ? remainingShare
      : Math.max(MIN_WHEEL_SHARE, remainingShare * (selected[index].probability / remainingProbability))
    wheelShares[index] = share
    remainingShare -= share
    remainingProbability -= selected[index].probability
  }

  // Allocate tenths of a percent by largest remainder so labels total 100.0%.
  const units = shares.map((share) => Math.floor(share * 1000))
  const remainderOrder = shares
    .map((share, index) => ({ index, remainder: share * 1000 - units[index] }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)
  const remaining = 1000 - units.reduce((sum, value) => sum + value, 0)
  for (let index = 0; index < remaining; index += 1) {
    units[remainderOrder[index].index] += 1
  }

  return selected.map((option, index) => ({
    ...option,
    wheelProbability: shares[index],
    wheelPercentage: units[index] / 10,
    wheelShare: wheelShares[index],
  }))
}

export async function getRealPredictions(prompt: string, temperature: number, { model, tokenizer }: ModelResources, instruction?: string) {
  if (!prompt.trim()) throw new Error('empty-prompt')
  const prefix = instruction ? `<|im_start|>user\n${instruction}<|im_end|>\n<|im_start|>assistant\n` : ''
  const inputs = tokenizer._call(prefix + prompt, { add_special_tokens: false })
  const length = inputs.input_ids?.dims[1] ?? 0
  if (!length) throw new Error('empty-prompt')
  if (length > MAX_PROMPT_TOKENS) {
    const prefixLength = prefix ? tokenizer._call(prefix, { add_special_tokens: false }).input_ids.dims[1] : 0
    const limit = prefixLength + MAX_PROMPT_TOKENS
    if (length > limit) {
      for (const [name, tensor] of Object.entries(inputs)) {
        // Keep [instruction | last 96 phrase tokens] in both the IDs and mask.
        const window = (tensor as Tensor).slice(null, [length - limit, length])
        if (prefixLength) {
          const data = window.data as BigInt64Array
          data.set((tensor.data as BigInt64Array).subarray(0, prefixLength))
        }
        inputs[name] = window
      }
    }
  }
  const output = await model.forward(inputs)
  try {
    const logits = output.logits as Tensor | undefined
    if (!logits) throw new Error('predict-failed')
    // GPU q4f16 returns half-precision logits. Convert numerically, rather than
    // interpreting their Uint16 storage as scores. Some exports return only
    // the final position, so select it from the output's own dimensions.
    const last = logits.slice(null, -1, null).to('float32')
    const safeTemperature = Math.max(0.2, Math.min(1.8, temperature))
    const scaled = Array.from(last.data, (value) => Number(value) / safeTemperature)
    const max = scaled.reduce((a, b) => Math.max(a, b), Number.NEGATIVE_INFINITY)
    if (!Number.isFinite(max)) throw new Error('predict-failed')
    const exps = scaled.map((value) => Math.exp(value - max))
    const total = exps.reduce((sum, value) => sum + value, 0)
    return getPredictionCandidates(exps.map((value) => value / total)).map(({ probability, tokenId }) => ({
      id: String(tokenId), probability,
      token: tokenizer.decode([tokenId], { clean_up_tokenization_spaces: false, skip_special_tokens: false }),
    }))
  } finally {
    // Unlike generate(), a bare forward() does not release its KV outputs.
    // The wheel starts a fresh inference each time and must not retain them.
    for (const value of Object.values(output)) {
      const tensor = value as Tensor
      if (tensor?.location === 'gpu-buffer') tensor.dispose()
    }
  }
}
