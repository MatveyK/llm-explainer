import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPredictionPrompt, getPredictionInput, predictionPromptReducer } from '../src/lib/predictionPrompt.ts'

const presets = {
  en: [
    { id: 'cat', phrase: 'The cat sleeps on' },
    { id: 'quote', phrase: 'It was the best of times, it was the worst of' },
    {
      id: 'capital',
      phrase: 'The capital of France is',
      context: 'The capital of Italy is Rome.\nThe capital of Germany is Berlin.',
    },
  ],
  fr: [
    { id: 'cat', phrase: 'Le chat dort sur' },
    { id: 'quote', phrase: 'Longtemps, je me suis couché de bonne' },
    {
      id: 'capital',
      phrase: 'La capitale de la France est',
      context: 'La capitale de l’Italie est Rome.\nLa capitale de l’Allemagne est Berlin.',
    },
  ],
}

for (const locale of ['en', 'fr']) {
  test(`${locale}: capital context stays separate and appears once across continuation and repeated predictions`, () => {
    const preset = presets[locale][2]
    let prompt = createPredictionPrompt(preset, locale)
    assert.equal(prompt.phrase, preset.phrase)
    assert.equal(getPredictionInput(prompt), `${preset.context}\n${preset.phrase}`)

    for (const token of [' Paris', '.', '\n']) {
      prompt = predictionPromptReducer(prompt, { type: 'append', token })
      assert.equal(prompt.presetId, 'capital')
      assert.equal(prompt.context, preset.context)
      const expected = `${preset.context}\n${prompt.phrase}`
      // Retries and temperature changes reuse the same prompt without mutating it.
      assert.equal(getPredictionInput(prompt), expected)
      assert.equal(getPredictionInput(prompt), expected)
      assert.equal(prompt.phrase.includes('Rome'), false)
    }
    assert.equal(prompt.phrase, `${preset.phrase} Paris.\n`)
  })

  test(`${locale}: selecting another preset removes capital context, and reselecting resets the phrase`, () => {
    const capital = createPredictionPrompt(presets[locale][2], locale)
    for (const preset of presets[locale].slice(0, 2)) {
      const selected = predictionPromptReducer(capital, { type: 'select', preset, locale })
      assert.equal(selected.presetId, preset.id)
      assert.equal(selected.context, undefined)
      assert.equal(getPredictionInput(selected), preset.phrase)
    }
    const continued = predictionPromptReducer(capital, { type: 'append', token: ' Paris' })
    assert.deepEqual(
      predictionPromptReducer(continued, { type: 'select', preset: presets[locale][2], locale }),
      capital,
    )
  })

  test(`${locale}: manual edits detach the preset even when its text is unchanged or emptied`, () => {
    const capital = createPredictionPrompt(presets[locale][2], locale)
    for (const phrase of [capital.phrase, 'My own phrase', '']) {
      const edited = predictionPromptReducer(capital, { type: 'edit', phrase })
      assert.equal(edited.presetId, null)
      assert.equal(edited.context, undefined)
      assert.equal(getPredictionInput(edited), phrase)
    }
  })

  test(`${locale}: switching languages resets every active preset and its context together`, () => {
    const nextLocale = locale === 'en' ? 'fr' : 'en'
    for (const preset of presets[locale]) {
      const continued = predictionPromptReducer(createPredictionPrompt(preset, locale), {
        type: 'append', token: ' continuation',
      })
      const localized = predictionPromptReducer(continued, {
        type: 'localize', presets: presets[nextLocale], locale: nextLocale,
      })
      const translated = presets[nextLocale].find(({ id }) => id === preset.id)
      assert.deepEqual(localized, createPredictionPrompt(translated, nextLocale))
      assert.equal(
        getPredictionInput(localized),
        translated.context ? `${translated.context}\n${translated.phrase}` : translated.phrase,
      )
    }
  })

  test(`${locale}: language changes preserve custom text and same-language updates preserve continuations`, () => {
    const capital = createPredictionPrompt(presets[locale][2], locale)
    const edited = predictionPromptReducer(capital, { type: 'edit', phrase: 'Custom text\nwith lines' })
    const nextLocale = locale === 'en' ? 'fr' : 'en'
    const localized = predictionPromptReducer(edited, {
      type: 'localize', presets: presets[nextLocale], locale: nextLocale,
    })
    assert.equal(localized.locale, nextLocale)
    assert.equal(localized.presetId, null)
    assert.equal(getPredictionInput(localized), edited.phrase)

    const continued = predictionPromptReducer(capital, { type: 'append', token: ' Paris' })
    assert.equal(predictionPromptReducer(continued, {
      type: 'localize', presets: presets[locale], locale,
    }), continued)
  })
}
