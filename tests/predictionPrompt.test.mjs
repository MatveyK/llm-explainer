import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPredictionPrompt, endsPredictionSentence, getPredictionInput, predictionPromptReducer } from '../src/lib/predictionPrompt.ts'

const phrases = { en: 'The capital of Switzerland is', fr: 'La capitale de la Suisse est' }
const capitals = { en: 'Bern', fr: 'Berne' }

for (const locale of ['en', 'fr']) {
  const initial = createPredictionPrompt(locale)
  const nextLocale = locale === 'en' ? 'fr' : 'en'
  const [context] = getPredictionInput(initial).split('\n')

  test(`${locale}: Swiss context stays separate from the editable phrase across predictions`, () => {
    assert.equal(initial.phrase, phrases[locale])
    assert.ok(context.includes(capitals[locale]))
    assert.match(context, /26 cantons/)
    assert.match(context, /franc/)
    for (const phrase of [initial.phrase, 'Custom text\nwith lines', '']) {
      let prompt = predictionPromptReducer(initial, { type: 'edit', phrase })
      let expected = phrase
      for (const token of [' test', '.', '\n']) {
        expected += token
        prompt = predictionPromptReducer(prompt, { type: 'append', token })
        assert.equal(prompt.phrase, expected)
        assert.equal(getPredictionInput(prompt), `${context}\n${expected}`)
      }
    }
  })

  test(`${locale}: switching languages translates the example and keeps manually edited text`, () => {
    const localize = { type: 'localize', locale: nextLocale }
    const continued = predictionPromptReducer(initial, { type: 'append', token: ' test' })
    const translated = createPredictionPrompt(nextLocale)
    assert.deepEqual(predictionPromptReducer(continued, localize), translated)
    assert.equal(predictionPromptReducer(continued, { type: 'localize', locale }), continued)

    const edited = predictionPromptReducer(continued, { type: 'edit', phrase: 'My question' })
    const localized = predictionPromptReducer(edited, localize)
    assert.equal(localized.phrase, edited.phrase)
    const [translatedContext] = getPredictionInput(translated).split('\n')
    assert.notEqual(translatedContext, context)
    assert.equal(getPredictionInput(localized), `${translatedContext}\nMy question`)
  })
}

test('a selected sentence ending pauses the wheel, including punctuation bundled with a word or newline', () => {
  for (const token of ['.', '.\n', 'Berne.', '。', '！？', '?!', '!»', '.”', '…']) {
    assert.equal(endsPredictionSentence(token), true, JSON.stringify(token))
  }
  for (const token of [' Ber', 'ne', ',', '3.14', '.ch', ' ']) {
    assert.equal(endsPredictionSentence(token), false, JSON.stringify(token))
  }
})
