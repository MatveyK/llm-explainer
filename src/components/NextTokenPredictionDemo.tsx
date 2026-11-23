import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { PredictionWheel } from './PredictionWheel'
import type { PredictionOption } from '../lib/predictionOptions'
import { predictionResource, predictNextTokens, wheelUsesInstruction } from '../lib/predictionModel'
import { createPredictionPrompt, isWheelEndToken, predictionPromptReducer, wheelInstructions } from '../lib/predictionPrompt'
import type { PredictionPreset, PredictionPrompt } from '../lib/predictionPrompt'
import { ModelLoadingStatus } from './ModelLoadingStatus'
import './NextTokenPredictionDemo.css'

type PredictionStatus = 'finished' | 'idle' | 'loading' | 'predicting' | 'ready' | 'failed'
type PredictionError = '' | 'empty-prompt' | 'load-failed' | 'predict-failed'

export function NextTokenPredictionDemo() {
  const { t, i18n } = useLingui()
  const starterPhrases = useMemo<PredictionPreset[]>(() => [
    { id: 'cat', phrase: t`The cat sleeps on` },
    { id: 'quote', phrase: t`It was the best of times, it was the worst of` },
    { id: 'capital', phrase: t`The capital of France is` },
  ], [t])
  const instruction = wheelUsesInstruction ? wheelInstructions[i18n.locale === 'fr' ? 'fr' : 'en'] : undefined
  const requestIdRef = useRef(0)
  const busyRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const [realPrompt, dispatchPrompt] = useReducer(
    predictionPromptReducer,
    undefined,
    () => createPredictionPrompt(starterPhrases[0], i18n.locale),
  )
  const [temperature, setTemperature] = useState(0.8)
  const [realOptions, setRealOptions] = useState<PredictionOption[]>([])
  const [status, setStatus] = useState<PredictionStatus>('idle')
  const [error, setError] = useState<PredictionError>('')
  const [lastAddedToken, setLastAddedToken] = useState('')
  const isBusy = status === 'loading' || status === 'predicting'
  const temperatureExplanation =
    temperature < 1
      ? t`Favors the most likely tokens.`
      : temperature > 1
        ? t`Spreads probabilities more evenly.`
        : t`Keeps the model's original probabilities.`
  const statusMessage =
    status === 'finished' ? t`End of text. Edit your phrase to continue.` : status === 'loading'
      ? t`Loading the prediction model in your browser. The first prediction may take a moment.`
      : status === 'predicting'
        ? t`Calculating the next-token distribution...`
        : status === 'ready'
          ? realOptions.length
            ? t`Choose a token from the wheel or list to continue.`
            : t`No token predictions are available. Try another phrase.`
          : status === 'failed'
            ? t`Click Predict to try again.`
            : t`Choose a phrase, then click Predict to begin.`
  const errorMessage =
    error === 'empty-prompt'
      ? t`Enter a prompt before asking the model for the next token.`
      : error === 'load-failed'
        ? t`The model could not be loaded. Check the network connection and try again.`
        : error === 'predict-failed'
          ? t`The model could not produce probabilities for that prompt.`
          : ''

  useEffect(() => () => {
    abortRef.current?.abort()
    requestIdRef.current += 1
  }, [])

  useEffect(() => {
    if (realPrompt.locale === i18n.locale) return

    dispatchPrompt({ type: 'localize', presets: starterPhrases, locale: i18n.locale })
    clearPredictions()
  }, [i18n.locale, realPrompt.locale, starterPhrases])

  function clearPredictions() {
    abortRef.current?.abort()
    requestIdRef.current += 1
    setRealOptions([])
    // A language change can invalidate a request while the model is still running.
    setStatus(busyRef.current ? 'predicting' : 'idle')
    setError('')
    setLastAddedToken('')
  }

  async function predictRealTokens(prompt = realPrompt) {
    // React state updates are batched; the ref also guards rapid input events.
    if (busyRef.current || prompt.locale !== i18n.locale) return
    setError('')

    if (!prompt.phrase.trim()) {
      setError('empty-prompt')
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    const nextRequestId = ++requestIdRef.current
    const isCurrentRequest = () =>
      requestIdRef.current === nextRequestId && prompt.locale === i18n.locale
    busyRef.current = true
    setStatus(predictionResource.getStatus() === 'ready' ? 'predicting' : 'loading')

    try {
      const predictions = await predictNextTokens(prompt.phrase, temperature, controller.signal, () => {
        if (isCurrentRequest()) setStatus('predicting')
      }, instruction)
      if (!isCurrentRequest()) return

      setRealOptions(predictions)
      setStatus('ready')
    } catch (caughtError) {
      if (!isCurrentRequest()) return

      setError(
        caughtError instanceof Error && caughtError.message === 'empty-prompt'
          ? 'empty-prompt'
          : caughtError instanceof Error && caughtError.message === 'load-failed' ? 'load-failed' : 'predict-failed',
      )
      setStatus('failed')
    } finally {
      busyRef.current = false
      if (!isCurrentRequest()) setStatus('idle')
    }
  }

  function appendRealToken(option: PredictionOption) {
    if (busyRef.current || status !== 'ready') return

    if (isWheelEndToken(option.token)) {
      setRealOptions([])
      setLastAddedToken('')
      setStatus('finished')
      return
    }

    const action = { type: 'append', token: option.token } as const
    const nextPrompt = predictionPromptReducer(realPrompt, action)
    dispatchPrompt(action)
    setLastAddedToken(option.token)
    void predictRealTokens(nextPrompt)
  }

  return (
    <section className="next-token-demo" aria-labelledby="next-token-demo-title">
      <div className="next-token-demo__header">
        <span className="next-token-label"><Trans>One token at a time</Trans></span>
        <h3 id="next-token-demo-title">
          <Trans>Next-token prediction wheel</Trans>
        </h3>
        <p>
          <Trans>
            Start a phrase, then choose its next token from the wheel or list. Each choice
            opens up new possibilities.
          </Trans>
        </p>
      </div>

      <div className="next-token-composer">
        <div className="next-token-toolbar">
          <div aria-label={t`Starter phrases`} className="next-token-starters" role="group">
            {starterPhrases.map((preset) => (
              <button
                aria-pressed={realPrompt.presetId === preset.id}
                disabled={isBusy}
                key={preset.id}
                onClick={() => {
                  dispatchPrompt({ type: 'select', preset, locale: i18n.locale })
                  clearPredictions()
                }}
                title={preset.phrase}
                type="button"
              >
                {preset.phrase}<span aria-hidden="true">…</span>
              </button>
            ))}
          </div>
          <div className="next-token-temperature">
            <label className="next-token-field">
              <span>
                <Trans>Temperature</Trans>
                <output>{temperature.toFixed(1)}</output>
              </span>
              <input
                aria-describedby="next-token-temperature-help"
                disabled={isBusy}
                max="1.8"
                min="0.2"
                onChange={(event) => {
                  setTemperature(Number(event.currentTarget.value))
                  clearPredictions()
                }}
                step="0.1"
                type="range"
                value={temperature}
              />
            </label>
            <p className="next-token-temperature-help" id="next-token-temperature-help">
              {temperatureExplanation}
            </p>
          </div>
        </div>

        <label className="next-token-field">
          <span><Trans>Your phrase</Trans></span>
          <textarea
            disabled={isBusy}
            onChange={(event) => {
              dispatchPrompt({ type: 'edit', phrase: event.currentTarget.value })
              clearPredictions()
            }}
            rows={Math.max(2, Math.min(6, realPrompt.phrase.split('\n').length))}
            value={realPrompt.phrase}
          />
        </label>
      </div>

      <div className="next-token-stage">
        {!isBusy && status !== 'failed' ? <ModelLoadingStatus resource={predictionResource} /> : null}
        <p className="next-token-status" role="status" aria-atomic="true">
          {lastAddedToken && status === 'ready' ? (
            <span className="next-token-sr-only">
              <Trans>Added {lastAddedToken} to your phrase.</Trans>{' '}
            </span>
          ) : null}
          {statusMessage}
        </p>
        {errorMessage ? <p className="next-token-error" role="alert">{errorMessage}</p> : null}
        <PredictionWheel
          busy={isBusy}
          disabled={status !== 'ready'}
          onPredict={() => { void predictRealTokens() }}
          onSelect={appendRealToken}
          options={realOptions}
        />
        <p className="next-token-caption">
          <Trans>
            The wheel shows up to five of the most likely tokens. Slice sizes are
            adjusted for easy selection; labels show probabilities rescaled to
            total 100%. The list shows original probabilities for these tokens
            and every other token with at least 0.25% probability.
          </Trans>
        </p>
      </div>
    </section>
  )
}
