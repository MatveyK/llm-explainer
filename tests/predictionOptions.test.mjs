import assert from 'node:assert/strict'
import { getRealPredictions } from '../src/lib/predictionOptions.ts'
import { test } from 'node:test'
import { getPredictionCandidates, getWheelOptions } from '../src/lib/predictionOptions.ts'

const optionsFrom = (probabilities) => probabilities.map((probability, index) => ({
  id: String(index), token: ` token ${index}`, probability,
}))

test('candidates include every token at the list cutoff and exclude smaller scores outside the top five', () => {
  const probabilities = [0.00249, 0.0025, 0.1, 0, 0.03, 0.02, 0.04, 0.05, 0.06, 0.07, 0.08, NaN, Infinity]
  const candidates = getPredictionCandidates(probabilities)
  assert.deepEqual(candidates.map(({ tokenId }) => tokenId), [2, 10, 9, 8, 7, 6, 4, 5, 1])
  assert.equal(candidates.at(-1).probability, 0.0025)
  for (const candidate of candidates) {
    assert.equal(candidate.probability, probabilities[candidate.tokenId])
  }
})

test('the wheel selects the five most likely tokens without changing list probabilities or ordering', () => {
  const options = optionsFrom([0.04, 0.1, 0.12, 0.08, 0.09, 0.06, 0.07, 0.02])
  const before = structuredClone(options)
  const wheel = getWheelOptions(options)
  assert.deepEqual(wheel.map(({ id }) => id), ['2', '1', '4', '3', '6'])
  assert.deepEqual(options, before)
  assert.equal(options.length, 8)
  const selectedMass = 0.12 + 0.1 + 0.09 + 0.08 + 0.07
  for (const option of wheel) {
    assert.equal(option.probability, options[Number(option.id)].probability)
    assert.ok(Math.abs(option.wheelProbability - option.probability / selectedMass) < 1e-12)
    assert.ok(Math.abs(option.wheelShare - option.wheelProbability) < 1e-12)
  }
})

test('small wheel slices are retained alongside more likely tokens', () => {
  const wheel = getWheelOptions(optionsFrom([0.74, 0.08, 0.07, 0.06, 0.05]))
  assert.deepEqual(wheel.map(({ id }) => id), ['0', '1', '2', '3', '4'])
  assert.deepEqual(wheel.map(({ wheelPercentage }) => wheelPercentage), [74, 8, 7, 6, 5])
  assert.ok(Math.abs(wheel.reduce((sum, option) => sum + option.wheelProbability, 0) - 1) < 1e-12)
})

test('99.8% and 0.2% predictions both survive candidate selection and appear on the wheel', () => {
  const candidates = getPredictionCandidates([0.998, 0.002])
  assert.deepEqual(candidates.map(({ tokenId }) => tokenId), [0, 1])
  const wheel = getWheelOptions(candidates.map(({ tokenId, probability }) => ({
    id: String(tokenId), token: ` token ${tokenId}`, probability,
  })))
  assert.deepEqual(wheel.map(({ wheelPercentage }) => wheelPercentage), [99.8, 0.2])
  assert.deepEqual(wheel.map(({ wheelProbability }) => wheelProbability), [0.998, 0.002])
  assert.deepEqual(wheel.map(({ wheelShare }) => wheelShare), [0.9, 0.1])
})

test('every slice remains selectable, even with one dominant token and four tiny alternatives', () => {
  const wheel = getWheelOptions(optionsFrom([0.998, 0.001, 0.0004, 0.0003, 0.0002, 0.0001]))
  assert.equal(wheel.length, 5)
  assert.ok(Math.abs(wheel[0].wheelShare - 0.6) < 1e-12)
  assert.deepEqual(wheel.slice(1).map(({ wheelShare }) => wheelShare), [0.1, 0.1, 0.1, 0.1])
  assert.ok(Math.abs(wheel.reduce((sum, option) => sum + option.wheelShare, 0) - 1) < 1e-12)
  assert.equal(wheel[0].probability, 0.998)
  assert.ok(wheel[0].wheelPercentage > 99)
})

test('enlarging small slices preserves the relative size of the remaining large slices', () => {
  const wheel = getWheelOptions(optionsFrom([0.6, 0.3, 0.07, 0.02, 0.01]))
  assert.deepEqual(wheel.slice(2).map(({ wheelShare }) => wheelShare), [0.1, 0.1, 0.1])
  assert.ok(Math.abs(wheel[0].wheelShare + wheel[1].wheelShare - 0.7) < 1e-12)
  assert.ok(Math.abs(wheel[0].wheelShare / wheel[1].wheelShare - 2) < 1e-12)
  assert.deepEqual(wheel.map(({ wheelPercentage }) => wheelPercentage), [60, 30, 7, 2, 1])
})

test('a slice pushed below the minimum by redistribution also gets the minimum', () => {
  const wheel = getWheelOptions(optionsFrom([0.88, 0.11, 0.01]))
  assert.deepEqual(wheel.map(({ wheelShare }) => wheelShare), [0.8, 0.1, 0.1])
})

test('slices already at or above the minimum keep their proportional sizes', () => {
  const wheel = getWheelOptions(optionsFrom([0.4, 0.2, 0.2, 0.1, 0.1]))
  for (const option of wheel) {
    assert.ok(Math.abs(option.wheelShare - option.wheelProbability) < 1e-12)
  }
})

test('low-probability candidates fill the wheel only up to its five-token limit', () => {
  const probabilities = [0.0001, 0.998, 0.0002, 0.0003, 0.0004, 0.001]
  const candidates = getPredictionCandidates(probabilities)
  assert.deepEqual(candidates.map(({ tokenId }) => tokenId), [1, 5, 4, 3, 2])
  const wheel = getWheelOptions(optionsFrom(probabilities))
  assert.deepEqual(wheel.map(({ id }) => id), ['1', '5', '4', '3', '2'])
})

test('a diffuse distribution still supplies five tokens below the list cutoff', () => {
  const candidates = getPredictionCandidates(Array(1000).fill(0.001))
  assert.deepEqual(candidates.map(({ tokenId }) => tokenId), [0, 1, 2, 3, 4])
})

test('one positive token fills the wheel', () => {
  const wheel = getWheelOptions(optionsFrom([0, 0.3, 0]))
  assert.equal(wheel.length, 1)
  assert.equal(wheel[0].probability, 0.3)
  assert.equal(wheel[0].wheelProbability, 1)
  assert.equal(wheel[0].wheelPercentage, 100)
  assert.equal(wheel[0].wheelShare, 1)
})

test('equal probabilities have stable order and labels total exactly 100.0%', () => {
  const wheel = getWheelOptions(optionsFrom([0.1, 0.1, 0.1]))
  assert.deepEqual(wheel.map(({ id }) => id), ['0', '1', '2'])
  assert.deepEqual(wheel.map(({ wheelPercentage }) => wheelPercentage), [33.4, 33.3, 33.3])
  assert.deepEqual(getWheelOptions(optionsFrom(Array(9).fill(0.1))).map(({ wheelPercentage }) => wheelPercentage), [20, 20, 20, 20, 20])
})

test('rounding preserves geometry and assigns the last tenth to the largest remainder', () => {
  const wheel = getWheelOptions(optionsFrom([0.2, 0.3, 0.4]))
  assert.deepEqual(wheel.map(({ wheelPercentage }) => wheelPercentage), [44.5, 33.3, 22.2])
  assert.ok(Math.abs(wheel[0].wheelProbability - 4 / 9) < 1e-12)
  assert.equal(wheel.reduce((sum, option) => sum + Math.round(option.wheelPercentage * 10), 0), 1000)
})

test('empty and unusable distributions produce no selectable options', () => {
  assert.deepEqual(getPredictionCandidates([]), [])
  assert.deepEqual(getPredictionCandidates([0, NaN, Infinity, -1]), [])
  assert.deepEqual(getWheelOptions([]), [])
  assert.deepEqual(getWheelOptions(optionsFrom([0, NaN, Infinity, -1])), [])
})
test('GPU prediction converts the final logits to float32 and releases every GPU output', async () => {
  const disposed = []
  const output = {
    logits: {
      dims: [1, 1, 3], location: 'cpu',
      slice(...indices) {
        assert.deepEqual(indices, [null, -1, null])
        return { to(dtype) { assert.equal(dtype, 'float32'); return { data: Float32Array.from([1, 3, -2]) } } }
      },
    },
    'present.0.key': { location: 'gpu-buffer', dispose() { disposed.push('key') } },
    'present.0.value': { location: 'gpu-buffer', dispose() { disposed.push('value') } },
  }
  const tokenizer = {
    _call: () => ({ input_ids: { dims: [1, 5] } }),
    decode: ([id]) => ['London', 'Paris', 'Rome'][id],
  }
  const result = await getRealPredictions('The capital of France is', 1, { model: { forward: async () => output }, tokenizer })
  assert.equal(result[0].token, 'Paris')
  assert.ok(Math.abs(result.reduce((sum, value) => sum + value.probability, 0) - 1) < 1e-6)
  assert.deepEqual(disposed, ['key', 'value'])
  output.logits.slice = () => { throw Error('conversion failed') }
  await assert.rejects(getRealPredictions('Paris', 1, { model: { forward: async () => output }, tokenizer }), /conversion failed/)
  assert.deepEqual(disposed, ['key', 'value', 'key', 'value'])
})

test('long prompts retain the latest 96 token IDs and the corresponding attention mask', async () => {
  const ids = Array.from({ length: 120 }, (_, index) => index)
  function tensor(values) {
    return { data: values, dims: [1, values.length], slice(_, [start, end]) { return tensor(values.slice(start, end)) } }
  }
  const tokenizer = { _call: () => ({ input_ids: tensor(ids), attention_mask: tensor(ids.map(() => 1)) }) }
  const model = { forward(inputs) {
    assert.deepEqual(inputs.input_ids.data, ids.slice(-96))
    assert.deepEqual(inputs.attention_mask.data, Array(96).fill(1))
    return {}
  } }
  await assert.rejects(getRealPredictions('long phrase', 0.8, { model, tokenizer }), /predict-failed/)
})

test('the model instruction precedes the most recent 96 phrase tokens on every prediction', async () => {
  const instruction = 'Write a short sentence.'
  const prefix = `<|im_start|>user\n${instruction}<|im_end|>\n<|im_start|>assistant\n`
  const phrase = 'Discard this beginning. ' + 'Keep this recent text. '.repeat(5)
  const tensor = data => ({
    data, dims: [1, data.length],
    slice(_, [start, end]) { return tensor(data.slice(start, end)) },
  })
  const tokenizer = { _call(text) {
    assert.ok(text === prefix + phrase || text === prefix)
    const ids = [...text].map(letter => letter.charCodeAt(0))
    return {
      input_ids: tensor(Int32Array.from(ids)),
      attention_mask: tensor(new Int32Array(ids.length).fill(1)),
    }
  } }
  const model = { async forward({ input_ids, attention_mask }) {
    assert.equal(String.fromCharCode(...input_ids.data), prefix + phrase.slice(-96))
    assert.deepEqual(attention_mask.dims, input_ids.dims)
    assert.ok(attention_mask.data.every(value => value === 1))
    throw Error('checked inputs')
  } }
  await assert.rejects(getRealPredictions(phrase, 0.8, { model, tokenizer }, instruction), /checked inputs/)
})
