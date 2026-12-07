import { useEffect, useReducer, useRef, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { PredictionWheel } from './PredictionWheel'
import type { PredictionOption } from '../lib/predictionOptions'
import { predictionResource, predictNextTokens } from '../lib/predictionModel'
import { createPredictionPrompt, endsPredictionSentence, getPredictionInput, predictionPromptReducer } from '../lib/predictionPrompt'
import { ModelLoadingStatus } from './ModelLoadingStatus'
import './NextTokenPredictionDemo.css'

type PredictionStatus = 'idle' | 'loading' | 'predicting' | 'ready' | 'paused' | 'failed'
type PredictionError = '' | 'empty-prompt' | 'load-failed' | 'predict-failed'

export function NextTokenPredictionDemo() {
  const { t, i18n } = useLingui()
  const locale = i18n.locale === 'fr' ? 'fr' : 'en'
  const requestIdRef = useRef(0)
  const busyRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const [realPrompt, dispatchPrompt] = useReducer(
    predictionPromptReducer,
    locale,
    createPredictionPrompt,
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
    status === 'loading'
      ? t`Loading the next-token model in your browser. The first prediction may take a moment.`
      : status === 'predicting'
        ? t`Calculating the next-token distribution...`
        : status === 'ready'
          ? realOptions.length
            ? t`Choose a token from the wheel or list to continue.`
            : t`No token predictions are available. Try another phrase.`
          : status === 'paused'
            ? t`Sentence complete. Edit your phrase or click Predict to continue.`
            : status === 'failed'
              ? t`Click Predict to try again.`
              : ''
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
    if (realPrompt.locale === locale) return

    dispatchPrompt({ type: 'localize', locale })
    clearPredictions()
  }, [locale, realPrompt.locale])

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
    let failureStage: PredictionError = 'load-failed'
    busyRef.current = true
    setStatus(predictionResource.getStatus() === 'ready' ? 'predicting' : 'loading')

    try {
      await predictionResource.load()
      if (!isCurrentRequest()) return

      failureStage = 'predict-failed'
      setStatus('predicting')
      const predictions = await predictNextTokens(getPredictionInput(prompt), temperature, controller.signal)
      if (!isCurrentRequest()) return

      setRealOptions(predictions)
      setStatus('ready')
    } catch (caughtError) {
      if (!isCurrentRequest()) return

      setError(
        caughtError instanceof Error && caughtError.message === 'empty-prompt'
          ? 'empty-prompt'
          : failureStage,
      )
      setStatus('failed')
    } finally {
      busyRef.current = false
      if (!isCurrentRequest()) setStatus('idle')
    }
  }

  function appendRealToken(option: PredictionOption) {
    if (busyRef.current || status !== 'ready') return

    const action = { type: 'append', token: option.token } as const
    const nextPrompt = predictionPromptReducer(realPrompt, action)
    dispatchPrompt(action)
    setLastAddedToken(option.token)
    if (endsPredictionSentence(option.token)) {
      setRealOptions([])
      setStatus('paused')
      return
    }
    void predictRealTokens(nextPrompt)
  }

  return (
    <section className="next-token-demo" aria-labelledby="next-token-demo-title">
      <div className="next-token-demo__header">
        <span className="next-token-label"><Trans>One token at a time</Trans></span>
        <h3 id="next-token-demo-title">
          <Trans>Next-token prediction wheel</Trans>
        </h3>
        <ol className="next-token-steps">
          <li><Trans>Enter your own phrase or keep the one provided.</Trans></li>
          <li><Trans>Click “Predict” in the center of the wheel.</Trans></li>
          <li><Trans>Choose the next token from the options on the wheel.</Trans></li>
        </ol>
      </div>

      <div className="next-token-composer">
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

      <div className="next-token-stage">
        {!isBusy && status !== 'failed' ? <ModelLoadingStatus resource={predictionResource} /> : null}
        <p className="next-token-status" role="status" aria-atomic="true">
          {lastAddedToken && (status === 'ready' || status === 'paused') ? (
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
            The wheel shows up to five of the most likely text tokens. Slice sizes are
            adjusted for easy selection. Labels show probabilities rescaled to
            total 100%. The list shows up to seven text tokens
            with their original probabilities.
          </Trans>
        </p>
      </div>
    </section>
  )
}
