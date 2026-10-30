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
