import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { PredictionWheel } from './PredictionWheel'
import type { PredictionOption } from '../lib/predictionOptions'
import { predictionResource, predictNextTokens } from '../lib/predictionModel'
import { createPredictionPrompt, endsPredictionSentence, getPredictionInput, predictionPromptReducer } from '../lib/predictionPrompt'
import { ModelLoadingStatus } from './ModelLoadingStatus'
import './NextTokenPredictionDemo.css'

type PredictionStatus = 'initial' | 'idle' | 'loading' | 'predicting' | 'ready' | 'paused' | 'failed'
type PredictionError = '' | 'empty-prompt' | 'load-failed' | 'predict-failed'

export function NextTokenPredictionDemo() {
  const { t, i18n } = useLingui()
  const locale = i18n.locale === 'fr' ? 'fr' : 'en'
  const abortRef = useRef<AbortController | null>(null)
  const [realPrompt, dispatchPrompt] = useReducer(
    predictionPromptReducer,
    locale,
    createPredictionPrompt,
  )
  const [temperature, setTemperature] = useState(0.8)
  const [realOptions, setRealOptions] = useState<PredictionOption[]>([])
  const [status, setStatus] = useState<PredictionStatus>('initial')
  const [error, setError] = useState<PredictionError>('')
  const [lastAddedToken, setLastAddedToken] = useState('')
  const changingLocale = realPrompt.locale !== locale
  const isBusy = status === 'loading' || status === 'predicting'
  const temperatureExplanation =
    temperature < 1
      ? t`Favors the most likely tokens.`
      : temperature > 1
        ? t`Spreads probabilities more evenly.`
        : t`Keeps the model's original probabilities.`
  const statusMessage =
    status === 'loading'
      ? t`Loading Qwen in your browser. The first prediction may take a moment.`
      : status === 'predicting'
        ? t`Calculating the next-token distribution...`
        : status === 'ready'
          ? realOptions.length
            ? t`Click Predict or choose a token from the wheel or list to continue.`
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
  }, [])

  useEffect(() => {
    if (realPrompt.locale === locale) return

    dispatchPrompt({ type: 'localize', locale })
    clearPredictions()
  }, [locale, realPrompt.locale])

  function clearPredictions() {
    abortRef.current?.abort()
    abortRef.current = null
    setRealOptions([])
    setStatus(current => current === 'initial' ? 'initial' : 'idle')
    setError('')
    setLastAddedToken('')
  }

  const appendToken = useCallback((option: PredictionOption) => {
    dispatchPrompt({ type: 'append', token: option.token })
    setLastAddedToken(option.token)
    setRealOptions([])
    setStatus(endsPredictionSentence(option.token) ? 'paused' : 'idle')
  }, [])

  const predictRealTokens = useCallback(async (action: 'start' | 'refresh' | 'append' = 'refresh') => {
    if (abortRef.current || realPrompt.locale !== i18n.locale) return
    setError('')

    if (!realPrompt.phrase.trim()) {
      setError('empty-prompt')
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    const isCurrentRequest = () => !controller.signal.aborted && realPrompt.locale === i18n.locale
    let failureStage: PredictionError = 'load-failed'
    setStatus(predictionResource.getStatus() === 'ready' ? 'predicting' : 'loading')

    try {
      await predictionResource.load()
      if (!isCurrentRequest()) return

      failureStage = 'predict-failed'
      setStatus('predicting')
      const predictions = await predictNextTokens(getPredictionInput(realPrompt), temperature, controller.signal)
      if (!isCurrentRequest()) return

      if (action === 'append' && predictions.length) {
        appendToken(predictions[0])
        return
      }
      setRealOptions(predictions)
      setStatus('ready')
    } catch (caughtError) {
      if (!isCurrentRequest()) return

      setError(
        caughtError instanceof Error && caughtError.message === 'empty-prompt'
          ? 'empty-prompt'
          : failureStage,
      )
      setStatus(action === 'start' ? 'initial' : 'failed')
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }, [realPrompt, temperature, i18n, appendToken])

  useEffect(() => {
    if (status !== 'idle' || !realPrompt.phrase.trim() || realPrompt.locale !== locale) return
    const timer = window.setTimeout(() => { void predictRealTokens() }, lastAddedToken ? 0 : 200)
    return () => window.clearTimeout(timer)
  }, [status, realPrompt, locale, lastAddedToken, predictRealTokens])

  function handlePredict() {
    if (status === 'ready' && realOptions.length) appendToken(realOptions[0])
    else void predictRealTokens(status === 'initial' ? 'start' : 'append')
  }

  return (
    <section className="next-token-demo" aria-labelledby="next-token-demo-title">
      <div className="next-token-demo__header">
        <span className="next-token-label"><Trans>Complete the sentence</Trans></span>
        <h3 id="next-token-demo-title">
          <Trans>Predict the next word piece with the wheel</Trans>
        </h3>
        <p className="next-token-instructions">
          <Trans>
            Click “Start” to see the choices. Then click “Predict” to add the most likely word piece,
            or select one yourself. You can also edit the sentence.
          </Trans>
        </p>
      </div>

      <div className="next-token-composer">
        <label className="next-token-field">
          <span><Trans>Your phrase</Trans></span>
          <textarea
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
              <Trans><mark className="keyword-highlight keyword-highlight-blue">Temperature</mark></Trans>
              <output>{temperature.toFixed(1)}</output>
            </span>
            <input
              aria-describedby="next-token-temperature-help"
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
        <PredictionWheel
          busy={changingLocale || isBusy || (status === 'idle' && lastAddedToken !== '')}
          disabled={status !== 'ready'}
          buttonLabel={status === 'initial' ? t`Start` : t`Predict`}
          onPredict={handlePredict}
          onSelect={appendToken}
          options={changingLocale ? [] : realOptions}
        >
          {status !== 'initial' && !isBusy && status !== 'failed' ? <ModelLoadingStatus resource={predictionResource} /> : null}
          <p className="next-token-status" role="status" aria-atomic="true">
            {lastAddedToken && (status === 'ready' || status === 'paused') ? (
              <span className="next-token-sr-only">
                <Trans>Added {lastAddedToken} to your phrase.</Trans>{' '}
              </span>
            ) : null}
            {statusMessage}
          </p>
          {errorMessage ? <p className="next-token-error" role="alert">{errorMessage}</p> : null}
        </PredictionWheel>
      </div>
    </section>
  )
}
