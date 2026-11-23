import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createPredictionPrompt, predictionPromptReducer } from '../src/lib/predictionPrompt.ts'

const presets = {
  en: [
    { id: 'cat', phrase: 'The cat sleeps on' },
    { id: 'quote', phrase: 'It was the best of times, it was the worst of' },
    {
      id: 'capital',
      phrase: 'The capital of France is',
    },
  ],
  fr: [
    { id: 'cat', phrase: 'Le chat dort sur' },
    { id: 'quote', phrase: 'Longtemps, je me suis couché de bonne' },
    {
      id: 'capital',
      phrase: 'La capitale de la France est',
    },
  ],
}

for (const locale of ['en', 'fr']) {
  test(`${locale}: selected and typed capital phrases stay identical through continuations`, () => {
    const preset = presets[locale][2]
    let selected = createPredictionPrompt(preset, locale)
    let typed = predictionPromptReducer(createPredictionPrompt(presets[locale][0], locale), { type: 'edit', phrase: preset.phrase })
    for (const token of [' Paris', '.', '\n']) {
      assert.equal(selected.phrase, typed.phrase)
      selected = predictionPromptReducer(selected, { type: 'append', token })
      typed = predictionPromptReducer(typed, { type: 'append', token })
    }
    assert.equal(typed.phrase, `${preset.phrase} Paris.\n`)
    assert.equal(selected.phrase, typed.phrase)
  })

  test(`${locale}: selecting another preset changes the phrase, and reselecting resets the phrase`, () => {
    const capital = createPredictionPrompt(presets[locale][2], locale)
    for (const preset of presets[locale].slice(0, 2)) {
      const selected = predictionPromptReducer(capital, { type: 'select', preset, locale })
      assert.equal(selected.presetId, preset.id)
      assert.equal(selected.phrase, preset.phrase)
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
      assert.equal(edited.phrase, phrase)
    }
  })

  test(`${locale}: switching languages resets every active preset to its translated phrase`, () => {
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
      assert.equal(localized.phrase, translated.phrase)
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
    assert.equal(localized.phrase, edited.phrase)

    const continued = predictionPromptReducer(capital, { type: 'append', token: ' Paris' })
    assert.equal(predictionPromptReducer(continued, {
      type: 'localize', presets: presets[locale], locale,
    }), continued)
  })
}
