import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getPredictionCandidates, getWheelOptions } from '../src/lib/predictionOptions.ts'

const optionsFrom = (probabilities) => probabilities.map((probability, index) => ({
  id: String(index), token: ` token ${index}`, probability,
}))

test('candidates include the cutoff, exclude smaller scores, and retain more than seven tokens', () => {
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
  }
})

test('tiny slices are removed iteratively and remaining shares are recomputed', () => {
  const wheel = getWheelOptions(optionsFrom([0.74, 0.08, 0.07, 0.06, 0.05]))
  assert.deepEqual(wheel.map(({ id }) => id), ['0', '1'])
  assert.ok(Math.abs(wheel[0].wheelProbability - 0.74 / 0.82) < 1e-12)
  assert.ok(wheel.every(({ wheelProbability }) => wheelProbability >= 0.08))
  assert.ok(Math.abs(wheel.reduce((sum, option) => sum + option.wheelProbability, 0) - 1) < 1e-12)
})

test('a slice at exactly eight percent is retained', () => {
  const wheel = getWheelOptions(optionsFrom([0.84, 0.08, 0.08]))
  assert.equal(wheel.length, 3)
  assert.deepEqual(wheel.map(({ wheelPercentage }) => wheelPercentage), [84, 8, 8])
})

test('one qualifying or overwhelmingly likely token fills the wheel', () => {
  for (const probabilities of [[0.3], [0.98, 0.005, 0.005, 0.005, 0.005]]) {
    const wheel = getWheelOptions(optionsFrom(probabilities))
    assert.equal(wheel.length, 1)
    assert.equal(wheel[0].probability, probabilities[0])
    assert.equal(wheel[0].wheelProbability, 1)
    assert.equal(wheel[0].wheelPercentage, 100)
  }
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
  assert.deepEqual(getPredictionCandidates([0, 0.001, 0.00249]), [])
  assert.deepEqual(getWheelOptions([]), [])
  assert.deepEqual(getWheelOptions(optionsFrom([0, NaN, Infinity, -1])), [])
})
