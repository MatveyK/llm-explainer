export type Vector2 = readonly [number, number]

export type IdealPresetId = 'size' | 'royalty'

export type IdealWordId =
  | 'small-man'
  | 'big-man'
  | 'small-woman'
  | 'big-woman'
  | 'man'
  | 'woman'
  | 'king'
  | 'queen'

export type IdealWord = {
  id: IdealWordId
  vector: Vector2
}

export type IdealEquation = {
  a: IdealWordId
  b: IdealWordId
  c: IdealWordId
}

export type IdealPreset = {
  id: IdealPresetId
  words: readonly IdealWord[]
  initialWordId: IdealWordId
  examples: readonly [IdealEquation, IdealEquation]
}

// These coordinates are authored for the lesson, not produced by a model.
export const idealPresets: Record<IdealPresetId, IdealPreset> = {
  size: {
    id: 'size',
    words: [
      { id: 'small-man', vector: [-1, -1] },
      { id: 'big-man', vector: [-1, 1] },
      { id: 'small-woman', vector: [1, -1] },
      { id: 'big-woman', vector: [1, 1] },
    ],
    initialWordId: 'small-man',
    examples: [
      { a: 'big-man', b: 'small-man', c: 'small-woman' },
      { a: 'big-woman', b: 'big-man', c: 'small-man' },
    ],
  },
  royalty: {
    id: 'royalty',
    words: [
      { id: 'man', vector: [-1, 0] },
      { id: 'woman', vector: [1, 0] },
      { id: 'king', vector: [-1, 1] },
      { id: 'queen', vector: [1, 1] },
    ],
    initialWordId: 'man',
    examples: [
      { a: 'king', b: 'man', c: 'woman' },
      { a: 'queen', b: 'king', c: 'man' },
    ],
  },
}

export function getIdealWord(preset: IdealPreset, id: IdealWordId): IdealWord {
  const word = preset.words.find((candidate) => candidate.id === id)

  if (!word) {
    throw new Error(`Unknown word ${id} in the ${preset.id} preset.`)
  }

  return word
}

export function addVectors(a: Vector2, b: Vector2): Vector2 {
  return [a[0] + b[0], a[1] + b[1]]
}

export function subtractVectors(a: Vector2, b: Vector2): Vector2 {
  return [a[0] - b[0], a[1] - b[1]]
}

export function calculateIdealEquation(preset: IdealPreset, equation: IdealEquation) {
  const a = getIdealWord(preset, equation.a)
  const b = getIdealWord(preset, equation.b)
  const c = getIdealWord(preset, equation.c)
  const displacement = subtractVectors(c.vector, b.vector)
  const result = addVectors(a.vector, displacement)
  const match = preset.words.find(
    (word) => word.vector[0] === result[0] && word.vector[1] === result[1],
  )

  return { a, b, c, displacement, result, match }
}

// Use one extent for both axes so a unit always has the same visual length.
export function getIdealPlotExtent(vectors: readonly Vector2[]): number {
  return Math.max(1, ...vectors.flatMap(([x, y]) => [Math.abs(x), Math.abs(y)])) + 0.6
}
