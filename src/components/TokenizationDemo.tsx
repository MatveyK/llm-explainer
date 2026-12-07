import { useEffect, useRef, useState } from 'react'
import { Plural, Trans, useLingui } from '@lingui/react/macro'
import { loadDemoTokenizer, showWhitespace, tokenizeForDisplay } from '../lib/tokenization'
import type { DemoTokenizer, DisplayToken } from '../lib/tokenization'
import { inferenceTokenizerResource } from '../lib/predictionModel'
import { ModelLoadingStatus } from './ModelLoadingStatus'
import './TokenizationDemo.css'

type Status = 'idle' | 'loading' | 'ready' | 'failed'

export function TokenizationDemo() {
  const { t } = useLingui()
  const [customInput, setCustomInput] = useState<string | null>(null)
  const input = customInput ?? t`Tokenization is surprisingly useful!`
  const [status, setStatus] = useState<Status>('idle')
  const [tokens, setTokens] = useState<DisplayToken[]>([])
  const [showAllTokens, setShowAllTokens] = useState(false)
  const [processedInput, setProcessedInput] = useState('')
  const [tokenizationFailed, setTokenizationFailed] = useState(false)
  const tokenizerRef = useRef<DemoTokenizer | null>(null)
  const loadingRef = useRef(false)
  const mountedRef = useRef(false)
  const currentInputRef = useRef(input)
  const isUpdating = status === 'ready' && processedInput !== input && !tokenizationFailed
  // Keep the last result visible while the next phrase is being tokenized.
  const allTokens = status === 'ready' && !tokenizationFailed ? tokens : []
  const visibleTokens = showAllTokens
    ? allTokens
    : allTokens.filter((token) => !token.isPartialCharacter && /\p{L}/u.test(token.text))
  const visibleCount = visibleTokens.length
  const totalCount = allTokens.length
  const hasPartialCharacters = visibleTokens.some((token) => token.isPartialCharacter)

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  function updateTokens(text: string, tokenizer: DemoTokenizer) {
    try {
      setTokens(tokenizeForDisplay(text, tokenizer))
      setProcessedInput(text)
      setTokenizationFailed(false)
    } catch {
      setTokenizationFailed(true)
    }
  }

  useEffect(() => {
    const tokenizer = tokenizerRef.current
    if (status !== 'ready' || !tokenizer) return

    // Empty input clears synchronously in the change handler.
    if (input === '' || input === processedInput) return

    const timeout = window.setTimeout(() => updateTokens(input, tokenizer), 150)
    return () => window.clearTimeout(timeout)
  }, [input, processedInput, status])

  useEffect(() => {
    currentInputRef.current = input
  }, [input])

  async function startDemo() {
    if (loadingRef.current) return
    loadingRef.current = true
    setStatus('loading')

    try {
      const tokenizer = await loadDemoTokenizer()
      if (!mountedRef.current) return

      tokenizerRef.current = tokenizer
      updateTokens(currentInputRef.current, tokenizer)
      setStatus('ready')
    } catch {
      if (mountedRef.current) setStatus('failed')
    } finally {
      loadingRef.current = false
    }
  }

  return (
    <div className="tokenization-demo">
      {status === 'idle' ? <ModelLoadingStatus resource={inferenceTokenizerResource} tokenizer /> : null}

      <label className="tokenization-field">
        <span><Trans>Your phrase</Trans></span>
        <textarea
          onChange={(event) => {
            const text = event.currentTarget.value
            currentInputRef.current = text
            setCustomInput(text)
            setTokenizationFailed(false)
            if (text === '') {
              setTokens([])
              setProcessedInput('')
            }
          }}
          rows={3}
          value={input}
        />
      </label>

      <label className="tokenization-filter">
        <input
          type="checkbox"
          checked={showAllTokens}
          onChange={(event) => setShowAllTokens(event.currentTarget.checked)}
        />
        <span><Trans>Show all tokens</Trans></span>
      </label>

      <div className="tokenization-results" aria-busy={isUpdating}>
        <p className="tokenization-count" role="status" aria-atomic="true">
          {status === 'loading' ? <Trans>Loading tokenizer...</Trans>
            : status === 'failed' ? <Trans>Tokenizer unavailable</Trans>
              : status === 'idle' ? <Trans>Your tokens will appear here.</Trans>
                : tokenizationFailed ? <Trans>Unable to tokenize this phrase.</Trans>
                  : showAllTokens ? <Plural value={visibleTokens.length} one="# token" other="# tokens" />
                    : <Trans>{visibleCount} of {totalCount} tokens shown</Trans>}
        </p>

        {status === 'failed' ? (
          <p className="tokenization-error" role="alert">
            <Trans>The tokenizer could not be loaded. Check your connection and press Retry.</Trans>
          </p>
        ) : tokenizationFailed ? (
          <p className="tokenization-error" role="alert">
            <Trans>The phrase could not be tokenized. Try editing it.</Trans>
          </p>
        ) : status === 'ready' && input === '' ? (
          <p className="tokenization-empty"><Trans>Type a phrase to see how it splits into tokens.</Trans></p>
        ) : status === 'ready' && !isUpdating && !showAllTokens && visibleCount === 0 ? (
          <p className="tokenization-empty">
            <Trans>No word tokens to display. Enable “Show all tokens” to see the full result.</Trans>
          </p>
        ) : null}

        {visibleTokens.length > 0 ? (
          <ol className="tokenization-tokens" aria-label={t`Tokens and vocabulary IDs`}>
            {visibleTokens.map((token, index) => (
              <li
                className={`tokenization-chip tokenization-chip--${index % 5}`}
                key={`${index}-${token.id}`}
              >
                <bdi className="tokenization-piece">
                  {showAllTokens ? showWhitespace(token.text) : token.text.trim()}
                </bdi>
                <span className="tokenization-id" aria-label={t`Token ID: ${token.id}`}>
                  {token.id}
                </span>
                {token.isPartialCharacter ? (
                  <span className="tokenization-partial"><Trans>Partial character</Trans></span>
                ) : null}
              </li>
            ))}
          </ol>
        ) : null}

        {showAllTokens ? (
          <p className="tokenization-legend">
            <Trans>· = space · ⇥ = tab · ↵ = newline · ␍ = carriage return</Trans>
          </p>
        ) : (
          <p className="tokenization-note">
            <Trans>This view shows words and word fragments. Other token types and whitespace markers are hidden.</Trans>
          </p>
        )}
        {hasPartialCharacters ? (
          <p className="tokenization-note">
            <Trans>
              Some characters, including emoji, span several tokens. Chips marked
              “Partial character” show the raw vocabulary entry for that piece.
            </Trans>
          </p>
        ) : null}
      </div>

      {status !== 'ready' ? (
        <div className="tokenization-controls">
          <button disabled={status === 'loading'} onClick={() => { void startDemo() }} type="button">
            {status === 'loading' ? <Trans>Loading tokenizer...</Trans>
              : status === 'failed' ? <Trans>Retry</Trans>
                : <Trans>Start demo</Trans>}
          </button>
        </div>
      ) : null}

      <p className="tokenization-note">
        <Trans>
          Each number is a token's ID in the model's vocabulary. A token can be a
          word, part of a word, or punctuation. Other models may split the same
          phrase differently.
        </Trans>
      </p>
    </div>
  )
}
