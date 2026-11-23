import { wheelCases, authorCases } from './cases.mjs'

const element = selector => document.querySelector(selector)
const authorText = () => element('.author-reply__text')?.textContent
const generate = () => element('.author-composer button[type=submit]').click()
const wheelReady = () => element('.next-token-options button:not(:disabled)')

async function until(condition, name, timeout = 240_000) {
  const deadline = performance.now() + timeout
  while (!condition()) {
    const error = element('.training-error,.next-token-error')
    if (error || performance.now() >= deadline) throw Error(name + ': ' + (error?.textContent || 'timed out'))
    await new Promise(resolve => setTimeout(resolve, 40))
  }
}

function edit(selector, text) {
  const field = element(selector)
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
  setter.call(field, text)
  field.dispatchEvent(new Event('input', { bubbles: true }))
}

async function selectLocale(locale) {
  if (document.documentElement.lang === locale) return
  const button = [...document.querySelectorAll('.language-button')].find(node => node.textContent.trim().toLowerCase() === locale)
  button.click()
  await until(() => document.documentElement.lang === locale && button.getAttribute('aria-pressed') === 'true', 'Switch locale')
}

async function predict(index = 0, phrase = '') {
  if (index < 3) document.querySelectorAll('.next-token-starters button')[index].click()
  else edit('.next-token-composer textarea', phrase)
  await until(() => !element('.next-token-wheel__predict').disabled, 'Reset wheel')
  const started = performance.now()
  element('.next-token-wheel__predict').click()
  await until(wheelReady, 'Predict')
  return performance.now() - started
}

// Check rendered choices after real clicks and edits, including identical visible inputs.
export async function checkWheel({ locales }, record) {
  await until(() => element('.next-token-composer textarea'), 'Mount wheel')
  for (const locale of locales) {
    await selectLocale(locale)
    const [cat, quote, france, baker] = wheelCases[locale]
    const french = locale === 'fr'
    const checks = [
      [2, france, 'Paris'], [3, france, 'Paris'], [3, france + ' ', 'Paris'],
      [3, french ? 'La capitale de l’Allemagne est' : 'The capital of Germany is', 'Berlin'],
      [1, quote, french ? 'heure' : 'times'], [3, baker, french ? 'four' : 'oven'],
    ]
    let presetChoices
    for (const [index, phrase, expected] of checks) {
      if (index >= 3 && element('.next-token-composer textarea').value === phrase) {
        edit('.next-token-composer textarea', cat)
        await until(() => element('.next-token-wheel__predict:not(:disabled)'), 'Clear previous phrase')
      }
      const elapsedMs = await predict(index, phrase)
      if (element('.next-token-composer textarea').value !== phrase) throw Error('Unexpected wheel input')
      const choices = [...document.querySelectorAll('.next-token-options li')].map(node => ({
        token: node.querySelector('.next-token-option-text').textContent.replaceAll('·', ' '),
        probability: node.querySelector('strong').textContent,
      }))
      await record({ kind: 'wheel-check', locale, preset: index < 3, phrase, choices, elapsedMs })
      if (choices[0].token.trim() !== expected) throw Error(phrase + ' ranked ' + choices[0].token + ' first')
      if (index === 2) presetChoices = choices
      if (index === 3 && phrase === france) {
        if (JSON.stringify(choices) !== JSON.stringify(presetChoices)) throw Error('Preset and typed text gave different probabilities')
        wheelReady().click()
        await until(() => element('.next-token-composer textarea').value === france + ' Paris' && wheelReady(), 'Append Paris and predict again')
      }
    }
    const complete = france + ' Paris.'
    await predict(3, complete)
    const endLabel = french ? 'Fin du texte' : 'End of text'
    const end = [...document.querySelectorAll('.next-token-options button')].find(button => button.querySelector('.next-token-option-text').textContent === endLabel)
    if (!end) throw Error('Missing end-of-text choice')
    end.click()
    await until(() => !wheelReady() && element('.next-token-wheel__predict:not(:disabled)'), 'Finish sentence')
    if (element('.next-token-composer textarea').value !== complete) throw Error('End token appended to text')
    await record({ kind: 'wheel-end-check', locale, phrase: complete })
  }
}

export async function run({ modelKey, modelPath, locales, limit, cases, repeats, stepCount }, record) {
  await until(() => element('.author-composer'), 'Mount lesson')
  if (![modelKey, modelPath].includes(import.meta.env.VITE_AUTHOR_MODEL)) throw Error('The lesson server must use the requested staged author model')
  const { authorResource, predictionResource, predictNextTokens } = await import('../src/lib/predictionModel.ts')
  await until(() => predictionResource.getStatus() === 'ready', 'Preload the wheel')
  if (authorResource.getStatus() !== 'idle') throw Error('Startup initialized the author session')
  await record({ kind: 'lesson-config', author: import.meta.env.VITE_AUTHOR_MODEL, prediction: import.meta.env.VITE_PREDICTION_MODEL })

  await predict()
  if (authorResource.getStatus() !== 'idle') throw Error('Prediction loaded author model')
  const suffix = 'The room was quiet. '.repeat(40) + 'The capital of France is'
  const predictTail = prefix => predictNextTokens(prefix + suffix, 0.8).then(options => options.slice(0, 5))
  const a = await predictTail('A completely different opening. ')
  const b = await predictTail('Once upon a time. ')
  if (JSON.stringify(a) !== JSON.stringify(b)) throw Error('Discarded prefix affected long-window predictions')
  const after = await predictNextTokens(suffix + a[0].token, 0.8)
  if (JSON.stringify(b) === JSON.stringify(after.slice(0, 5))) throw Error('Appended token was lost')
  await record({ kind: 'lesson-long-window', prefixIgnored: true, lastTokenUsed: true })

  element('#training').scrollIntoView({ block: 'start', behavior: 'instant' })
  await until(() => authorResource.getStatus() === 'ready', 'Training chapter warms the author session')
  if (authorText() || predictionResource.getStatus() !== 'idle') throw Error('Unexpected state after author warm-up')
  await record({ kind: 'lesson-author-warmup', visibleBeforeGenerate: true })
  generate()
  await until(authorText, 'First visible author text')
  element('.author-composer .training-actions button[type=button]').click()
  await until(() => !element('.author-field textarea').disabled, 'Stop')
  const partial = authorText()
  await predict()
  if (authorText() !== partial) throw Error('Stopped stream updated its reply')
  generate()
  await until(() => element('.author-field textarea').disabled && authorText(), 'Restart generation')
  await selectLocale(document.documentElement.lang === 'fr' ? 'en' : 'fr')
  await until(() => !authorText() && !element('.author-field textarea').disabled, 'Cancel on locale change')
  await predict()
  await record({ kind: 'lesson-checks', stop: true, localeChange: true, switchAndReload: true })

  for (const locale of locales) {
    await selectLocale(locale)
    for (const [index, phrase] of wheelCases[locale].slice(0, limit).entries()) {
      const warm = predictionResource.getStatus() === 'ready'
      await record({ kind: 'lesson-wheel', locale, index, step: 0, warm, elapsedMs: await predict(index, phrase) })
      for (let step = 1; step < stepCount; step++) {
        const first = wheelReady().querySelector('.next-token-option-text').textContent
        if (first === (locale === 'fr' ? 'Fin du texte' : 'End of text')) break
        const before = element('.next-token-composer textarea').value
        const started = performance.now()
        wheelReady().click()
        await until(() => element('.next-token-composer textarea').value !== before && wheelReady(), 'Append and predict')
        await record({ kind: 'lesson-wheel', locale, index, step, warm: true, elapsedMs: performance.now() - started })
      }
    }

    for (const [index, prompt] of authorCases[locale].slice(0, limit).entries()) {
      if (cases && !cases.includes(index)) continue
      for (let repeat = 0; repeat < repeats; repeat++) {
        if (index < 3) document.querySelectorAll('.author-starters button')[index].click()
        else edit('.author-field textarea', prompt)
        await new Promise(resolve => requestAnimationFrame(resolve))
        if (element('.author-field textarea').value !== prompt) throw Error('Wrong question in composer')
        const warm = authorResource.getStatus() === 'ready'
        const started = performance.now()
        generate()
        await until(() => element('.author-field textarea').disabled && !element('.author-performance'), 'Submit question')
        await until(authorText, 'Visible text after click')
        const firstVisibleMs = performance.now() - started
        await until(() => element('.author-performance'), 'Completed reply')
        await record({ kind: 'lesson-author', locale, prompt, repeat, warm, firstVisibleMs, elapsedMs: performance.now() - started, text: authorText() })
      }
    }
  }
  const { embeddingResource } = await import('../src/lib/embeddingModel.ts')
  const { getAttentionResource } = await import('../src/lib/attentionModel.ts')
  await record({ kind: 'lesson-resources', embedding: embeddingResource.getStatus(),
    frAttention: getAttentionResource('fr').getStatus(), enAttention: getAttentionResource('en').getStatus() })
}
