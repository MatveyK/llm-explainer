import type { Tensor } from '@huggingface/transformers'
import type { ModelResources } from './predictionModel'


export type PredictionOption = {
  id: string
  // The model's probability after temperature is applied, before wheel rescaling.
  probability: number
  token: string
}

export type WheelOption = PredictionOption & {
  wheelProbability: number
  wheelPercentage: number
}

const MIN_TOKEN_PROBABILITY = 0.0025
const MAX_WHEEL_OPTIONS = 5
const MIN_WHEEL_SHARE = 0.08

export function getPredictionCandidates(probabilities: readonly number[]) {
  return probabilities
    .map((probability, tokenId) => ({ probability, tokenId }))
    .filter(({ probability }) => Number.isFinite(probability) && probability >= MIN_TOKEN_PROBABILITY)
    .sort((a, b) => b.probability - a.probability)
}

export function getWheelOptions(options: readonly PredictionOption[]): WheelOption[] {
  const selected = options
    .filter(({ probability }) => Number.isFinite(probability) && probability > 0)
    .sort((a, b) => b.probability - a.probability)
    .slice(0, MAX_WHEEL_OPTIONS)

  if (!selected.length) return []

  let total = selected.reduce((sum, option) => sum + option.probability, 0)
  while (selected.length > 1 && selected[selected.length - 1].probability / total + Number.EPSILON < MIN_WHEEL_SHARE) {
    selected.pop()
    total = selected.reduce((sum, option) => sum + option.probability, 0)
  }

  const shares = selected.map((option) => option.probability / total)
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
  }))
}

export async function getRealPredictions(prompt: string, temperature: number, { model, tokenizer }: ModelResources) {
  const inputs = tokenizer._call(prompt, { add_special_tokens: false, max_length: 96, truncation: true })
  const inputIds = inputs.input_ids
  if (!inputIds || !(inputIds.dims[inputIds.dims.length - 1] > 0)) throw new Error('empty-prompt')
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
