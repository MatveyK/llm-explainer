import assert from 'node:assert/strict'
import test from 'node:test'
import {
  calculateIdealEquation,
  getIdealPlotExtent,
  idealPresets,
} from '../src/lib/idealEmbeddings.ts'

test('the guided size examples transfer one feature and preserve the other', () => {
  const preset = idealPresets.size
  const first = calculateIdealEquation(preset, preset.examples[0])
  const second = calculateIdealEquation(preset, preset.examples[1])

  assert.deepEqual(first.displacement, [2, 0])
  assert.deepEqual(first.result, [1, 1])
  assert.equal(first.match?.id, 'big-woman')
  assert.deepEqual(second.displacement, [0, -2])
  assert.deepEqual(second.result, [1, -1])
  assert.equal(second.match?.id, 'small-woman')
})

test('the guided royalty examples transfer one feature and preserve the other', () => {
  const preset = idealPresets.royalty
  const first = calculateIdealEquation(preset, preset.examples[0])
  const second = calculateIdealEquation(preset, preset.examples[1])

  assert.deepEqual(first.displacement, [2, 0])
  assert.deepEqual(first.result, [1, 1])
  assert.equal(first.match?.id, 'queen')
  assert.deepEqual(second.displacement, [0, -1])
  assert.deepEqual(second.result, [1, 0])
  assert.equal(second.match?.id, 'woman')
})

test('equal B and C leave every possible starting word unchanged', () => {
  for (const preset of Object.values(idealPresets)) {
    for (const a of preset.words) {
      for (const b of preset.words) {
        const result = calculateIdealEquation(preset, { a: a.id, b: b.id, c: b.id })
        assert.deepEqual(result.displacement, [0, 0])
        assert.deepEqual(result.result, a.vector)
        assert.equal(result.match?.id, a.id)
      }
    }
  }
})

test('edited equations can reverse a direction', () => {
  const result = calculateIdealEquation(idealPresets.royalty, { a: 'queen', b: 'woman', c: 'man' })
  assert.deepEqual(result.displacement, [-2, 0])
  assert.deepEqual(result.result, [-1, 1])
  assert.equal(result.match?.id, 'king')
})

test('results outside the vocabulary retain their coordinates without snapping', () => {
  const size = calculateIdealEquation(idealPresets.size, { a: 'big-woman', b: 'small-man', c: 'big-woman' })
  const royalty = calculateIdealEquation(idealPresets.royalty, { a: 'man', b: 'queen', c: 'man' })

  assert.deepEqual(size.result, [3, 3])
  assert.equal(size.match, undefined)
  assert.deepEqual(royalty.result, [-3, -1])
  assert.equal(royalty.match, undefined)
})

test('all 128 possible equations fit inside equal, padded axis bounds', () => {
  let equationCount = 0
  for (const preset of Object.values(idealPresets)) {
    for (const a of preset.words) {
      for (const b of preset.words) {
        for (const c of preset.words) {
          const result = calculateIdealEquation(preset, { a: a.id, b: b.id, c: c.id })
          const vectors = [...preset.words.map((word) => word.vector), result.result]
          const extent = getIdealPlotExtent(vectors)
          for (const [x, y] of vectors) {
            assert.ok(Math.abs(x) < extent)
            assert.ok(Math.abs(y) < extent)
          }
          assert.equal(extent, getIdealPlotExtent(vectors.map(([x, y]) => [y, x])))
          if (result.match) assert.deepEqual(result.result, result.match.vector)
          equationCount++
        }
      }
    }
  }
  assert.equal(equationCount, 128)
})
