import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { generateAuthorReply } from '../lib/authorModel'
import { authorContextMessages, authorReplyPrefix } from '../lib/authorGeneration'
import type { AuthorGenerationStage, AuthorLocale, GenerationMetrics } from '../lib/authorGeneration'
import type { QwenBackend } from '../lib/qwenWorkerProtocol'
import { authorResource } from '../lib/predictionModel'
import { ModelLoadingStatus } from './ModelLoadingStatus'
import './TrainingDemos.css'

type Status = 'idle' | AuthorGenerationStage | 'ready' | 'stopped' | 'failed'

export function AuthorStyleDemo() {
  const { t, i18n } = useLingui()
  const locale: AuthorLocale = i18n.locale === 'fr' ? 'fr' : 'en'
  const author = locale === 'fr' ? 'Molière' : 'Shakespeare'
  const starters = [t`How can I politely decline an invitation?`, t`Give me advice for studying.`, t`What is a telephone?`]
  const [preset, setPreset] = useState<number | null>(0)
  const [customPrompt, setCustomPrompt] = useState('')
  const prompt = preset === null ? customPrompt : starters[preset]
  const replyPrefix = authorReplyPrefix(locale, prompt)
  const startedAt = useRef(0)
  const [firstTextMs, setFirstTextMs] = useState<number | null>(null)
  const requestRef = useRef<AbortController | null>(null)
  const [result, setResult] = useState({ locale, text: '' })
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [performanceResult, setPerformanceResult] = useState<{ locale: AuthorLocale; metrics: GenerationMetrics; backend: QwenBackend } | null>(null)
  const busy = status === 'loading' || status === 'waiting' || status === 'generating'
  const reply = result.locale === locale ? result.text : ''

  useLayoutEffect(() => {
    if (reply && firstTextMs === null) {
      setFirstTextMs(performance.now() - startedAt.current)
    }
  }, [reply, firstTextMs])

  useEffect(() => {
    requestRef.current?.abort()
    requestRef.current = null
    setResult({ locale, text: '' })
    setStatus('idle')
    setError('')
    setPerformanceResult(null)
    return () => { requestRef.current?.abort(); requestRef.current = null }
  }, [locale])

  function clearReply() {
    setPerformanceResult(null)
    setResult({ locale, text: '' })
    setStatus('idle')
    setError('')
  }

  function stop() {
    requestRef.current?.abort()
    requestRef.current = null
    setStatus('stopped')
  }

  async function generate() {
    if (requestRef.current) return
    startedAt.current = performance.now()
    setFirstTextMs(null)
    clearReply()
    const controller = new AbortController()
    requestRef.current = controller
    const current = () => requestRef.current === controller && !controller.signal.aborted && i18n.locale === locale
    setStatus('loading')
    try {
      await generateAuthorReply({
        locale,
        prompt,
        signal: controller.signal,
        onStage: (stage) => { if (current()) setStatus(stage) },
        onText: (text) => {
          if (!current()) return
          if (!text) setFirstTextMs(null)
          setResult({ locale, text })
        },
        onPerformance: (metrics, backend) => { if (current()) setPerformanceResult({ locale, metrics, backend }) },
      })
      if (current()) setStatus('ready')
    } catch (caught) {
      if (!current()) return
      setError(caught instanceof Error ? caught.message : 'generate-failed')
      setStatus('failed')
    } finally {
      if (requestRef.current === controller) requestRef.current = null
    }
  }

  const errorMessage = error === 'empty-prompt'
    ? t`Enter a question before generating a reply.`
    : error === 'prompt-too-long'
      ? t`This question and the instructions exceed 1,024 tokens. Shorten your question and try again.`
      : error === 'load-failed'
        ? t`The model could not be loaded. Check the network connection and try again.`
        : error === 'empty-reply'
          ? t`The model ended without a reply. Try another question or generate again.`
          : error ? t`The reply could not be generated. Try again.` : ''
  const statusMessage = {
    idle: t`Ask a question to hear a different voice.`,
    loading: t`Loading the author model…`,
    waiting: t`Waiting for the other demo to finish using the model…`,
    generating: t`Writing the reply, one token at a time…`,
    ready: t`Reply complete. Try another question.`,
    stopped: t`Generation stopped. You can generate a new reply.`,
    failed: t`Generate again to retry.`,
  }[status]
  const metrics = status === 'ready' && performanceResult?.locale === locale ? performanceResult.metrics : null
  const firstTextSeconds = firstTextMs !== null ? (firstTextMs / 1000).toLocaleString(locale, { maximumFractionDigits: 1 }) : ''
  const tokensPerSecond = metrics?.tokensPerSecond?.toLocaleString(locale, { maximumFractionDigits: 1 })

  return (
    <section className="training-demo author-demo" aria-labelledby="author-demo-title">
      <header className="training-demo__header">
        <h3 id="author-demo-title"><Trans>A reply inspired by {author}</Trans></h3>
        <p><Trans>The instructions set the style. The model then replies to your question.</Trans></p>
      </header>
      <form className="author-composer" onSubmit={(event) => { event.preventDefault(); void generate() }}>
        <div className="author-starters" role="group" aria-label={t`Starter questions`}>
          {starters.map((starter, index) => <button key={index} className="training-secondary" type="button" disabled={busy} aria-pressed={preset === index} onClick={() => { setPreset(index); clearReply() }}>{starter}</button>)}
        </div>
        <label className="author-field">
          <span><Trans>Your question</Trans></span>
          <textarea value={prompt} rows={3} disabled={busy} onChange={(event) => { setPreset(null); setCustomPrompt(event.target.value); clearReply() }} />
        </label>
        <div className="training-actions">
          <button type="submit" disabled={busy}><Trans>Generate</Trans><span aria-hidden="true"> →</span></button>
          {busy && <button type="button" className="training-secondary" onClick={stop}><Trans>Stop</Trans></button>}
        </div>
        {!busy && <ModelLoadingStatus resource={authorResource} />}
        <p className="author-status" role="status" aria-atomic="true">{statusMessage}</p>
        {errorMessage && <p className="training-error" role="alert">{errorMessage}</p>}
      </form>
      <div className="author-reply" aria-labelledby="author-reply-label" aria-busy={busy}>
        <span id="author-reply-label" className="training-card-label"><Trans>{author}'s imagined reply</Trans></span>
        {reply ? <p className="author-reply__text">{reply}</p> : <p className="author-reply__placeholder"><Trans>The stage is yours. The reply will appear here.</Trans></p>}
        {metrics && <p className="author-performance" title={t`Time to first text includes loading and waiting.`}>
          <Trans>First text: {firstTextSeconds} s</Trans>
          {tokensPerSecond && <> · <Trans>{tokensPerSecond} tokens/s</Trans></>}
          {' · '}{performanceResult?.backend.device === 'webgpu' ? t`GPU acceleration` : t`CPU`}
        </p>}
      </div>
      <details className="author-context">
        <summary><Trans>See the context</Trans></summary>
        {authorContextMessages(locale, prompt).map(({ role, content }, index) => (
          <div key={index}>
            {role === 'user' && <p><Trans>Example question</Trans></p>}
            {role === 'assistant' && <p><Trans>Example reply</Trans></p>}
            <pre>{content}</pre>
          </div>
        ))}
        <p><Trans>Each reply starts a fresh conversation. Your question follows the context shown above.</Trans></p>
        {replyPrefix && <>
          <p><Trans>A few examples set the scene. Your question becomes the next line of the dialogue.</Trans></p>
          <pre>{replyPrefix}</pre>
        </>}
      </details>
    </section>
  )
}
