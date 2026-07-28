import { useId, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './AttentionMechanismExplorer.css'

type AttentionHeadId = 'previous' | 'content' | 'broad'

type AttentionTokenKind = 'content' | 'function' | 'number' | 'punctuation'

type AttentionToken = {
  id: string
  kind: AttentionTokenKind
  label: string
  normalized: string
}

type AttentionWeight = {
  token: AttentionToken
  value: number
}

type AttentionMechanismExplorerProps = {
  initialText?: string
  maxTokens?: number
}

const DEFAULT_TEXT =
  'The tired cat sat on the warm mat because the cat wanted rest.'
const DEFAULT_MAX_TOKENS = 24
const TOKEN_PATTERN =
  /[\p{L}\p{M}]+(?:[.'-][\p{L}\p{M}]+)*|\p{N}+(?:[.,]\p{N}+)*|[^\s]/gu

const FUNCTION_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'because',
  'but',
  'by',
  'ce',
  'ces',
  'dans',
  'de',
  'des',
  'du',
  'elle',
  'en',
  'et',
  'for',
  'he',
  'il',
  'in',
  'is',
  'it',
  'la',
  'le',
  'les',
  'of',
  'on',
  'or',
  'pour',
  'que',
  'qui',
  'she',
  'the',
  'to',
  'un',
  'une',
  'with',
])

const HEAD_IDS: AttentionHeadId[] = ['previous', 'content', 'broad']

function normalizeToken(token: string) {
  return token
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
}

function getTokenKind(label: string): AttentionTokenKind {
  const normalized = normalizeToken(label)

  if (/^\p{N}/u.test(label)) {
    return 'number'
  }

  if (!/[\p{L}\p{N}]/u.test(label)) {
    return 'punctuation'
  }

  return FUNCTION_WORDS.has(normalized) ? 'function' : 'content'
}

function parseTokens(input: string) {
  const matches = input.match(TOKEN_PATTERN) ?? []

  return matches.map((label, index) => ({
    id: `${label}-${index}`,
    kind: getTokenKind(label),
    label,
    normalized: normalizeToken(label),
  }))
}

function getTokenPosition(index: number, count: number) {
  if (count <= 1) {
    return 50
  }

  return 5 + (index / (count - 1)) * 90
}

function getStableVariation(token: AttentionToken, index: number) {
  const hash = Array.from(token.normalized).reduce(
    (total, char) => total + char.charCodeAt(0),
    index * 17,
  )

  return (hash % 11) / 24
}

function sharesStem(a: AttentionToken, b: AttentionToken) {
  if (a.normalized.length < 4 || b.normalized.length < 4) {
    return false
  }

  return (
    a.normalized.slice(0, 4) === b.normalized.slice(0, 4) ||
    a.normalized.slice(-4) === b.normalized.slice(-4)
  )
}

function scorePreviousHead(
  tokens: AttentionToken[],
  queryIndex: number,
  keyIndex: number,
) {
  const key = tokens[keyIndex]
  const distance = queryIndex - keyIndex
  let score = keyIndex === queryIndex ? 0.95 : 0.22 / (distance + 1)

  if (distance === 1) {
    score += 2.6
  }

  if (key.kind === 'punctuation') {
    score *= 0.35
  }

  return score
}

function scoreContentHead(
  tokens: AttentionToken[],
  queryIndex: number,
  keyIndex: number,
) {
  const query = tokens[queryIndex]
  const key = tokens[keyIndex]
  const distance = queryIndex - keyIndex
  let score = 0.16 + 0.42 / (distance + 1)

  if (keyIndex === queryIndex) {
    score += 1.15
  }

  if (
    keyIndex !== queryIndex &&
    key.normalized.length > 1 &&
    key.normalized === query.normalized
  ) {
    score += 2.45
  }

  if (key.kind === query.kind) {
    score += 0.5
  }

  if (key.kind === 'content' && query.kind === 'content') {
    score += 0.45
  }

  if (sharesStem(query, key)) {
    score += 1.1
  }

  if (distance === 1) {
    score += 0.45
  }

  if (key.kind === 'punctuation') {
    score *= 0.38
  }

  return score
}

function scoreBroadHead(
  tokens: AttentionToken[],
  queryIndex: number,
  keyIndex: number,
) {
  const key = tokens[keyIndex]
  const distance = queryIndex - keyIndex
  let score = 0.72 + getStableVariation(key, keyIndex)

  score += 0.18 / (distance + 1)

  if (keyIndex === queryIndex) {
    score += 0.22
  }

  if (key.kind === 'punctuation') {
    score *= 0.5
  }

  return score
}

function getAttentionWeights(
  tokens: AttentionToken[],
  queryIndex: number,
  headId: AttentionHeadId,
): AttentionWeight[] {
  const rawScores = tokens.map((token, keyIndex) => {
    if (keyIndex > queryIndex) {
      return { token, value: 0 }
    }

    const score =
      headId === 'previous'
        ? scorePreviousHead(tokens, queryIndex, keyIndex)
        : headId === 'content'
          ? scoreContentHead(tokens, queryIndex, keyIndex)
          : scoreBroadHead(tokens, queryIndex, keyIndex)

    return { token, value: Math.max(0, score) }
  })
  const total = rawScores.reduce((sum, weight) => sum + weight.value, 0)

  if (total === 0) {
    return rawScores
  }

  return rawScores.map((weight) => ({
    ...weight,
    value: weight.value / total,
  }))
}

function getTopWeights(weights: AttentionWeight[], count = 5) {
  return [...weights]
    .filter((weight) => weight.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, count)
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`
}

function truncateLabel(label: string) {
  return label.length > 10 ? `${label.slice(0, 9)}...` : label
}

function getAttentionStroke(weight: number, maxWeight: number) {
  const intensity = maxWeight === 0 ? 0 : weight / maxWeight
  const red = Math.round(225 - intensity * 40)
  const green = Math.round(181 - intensity * 95)
  const blue = Math.round(78 - intensity * 30)

  return `rgb(${red} ${green} ${blue})`
}

export function AttentionMechanismExplorer({
  initialText = DEFAULT_TEXT,
  maxTokens = DEFAULT_MAX_TOKENS,
}: AttentionMechanismExplorerProps) {
  const { t } = useLingui()
  const titleId = useId()
  const [input, setInput] = useState(initialText)
  const [headId, setHeadId] = useState<AttentionHeadId>('content')
  const [selectedIndex, setSelectedIndex] = useState(4)
  const [focusedKeyIndex, setFocusedKeyIndex] = useState<number | null>(null)
  const tokenLimit = Math.max(1, Math.floor(maxTokens))
  const sourceText = input.trim().length > 0 ? input : initialText
  const allTokens = useMemo(() => parseTokens(sourceText), [sourceText])
  const visibleTokens = allTokens.slice(0, tokenLimit)
  const queryIndex = Math.min(selectedIndex, Math.max(visibleTokens.length - 1, 0))
  const weights = useMemo(
    () => getAttentionWeights(visibleTokens, queryIndex, headId),
    [headId, queryIndex, visibleTokens],
  )
  const queryToken = visibleTokens[queryIndex]
  const inspectedIndex = focusedKeyIndex ?? queryIndex
  const inspectedWeight = weights[inspectedIndex]
  const topWeights = getTopWeights(weights)
  const maxWeight = weights.reduce(
    (max, weight) => Math.max(max, weight.value),
    0,
  )
  const hiddenCount = Math.max(0, allTokens.length - visibleTokens.length)
  const fanWidth = Math.max(760, visibleTokens.length * 54)

  function getHeadLabel(nextHeadId: AttentionHeadId) {
    if (nextHeadId === 'previous') {
      return t`Previous token`
    }

    if (nextHeadId === 'content') {
      return t`Content`
    }

    return t`Broad`
  }

  function getHeadDescription() {
    if (headId === 'previous') {
      return t`This head mostly looks one step back, like a simple copying or continuation habit.`
    }

    if (headId === 'content') {
      return t`This head favors repeated words, similar word shapes, and content-bearing tokens.`
    }

    return t`This head spreads attention across many earlier tokens instead of locking onto one.`
  }

  return (
    <section
      aria-labelledby={titleId}
      className="attention-explorer"
      style={{ '--attention-fan-width': `${fanWidth}px` } as CSSProperties}
    >
      <div className="attention-explorer-header">
        <div>
          <h3 id={titleId}>
            <Trans>Attention fan</Trans>
          </h3>
          <p>
            <Trans>
              Edit the sentence, choose a head, then pick the token doing the
              looking.
            </Trans>
          </p>
        </div>
        <div
          aria-label={t`Attention head`}
          className="attention-head-tabs"
          role="tablist"
        >
          {HEAD_IDS.map((nextHeadId) => (
            <button
              aria-selected={headId === nextHeadId}
              key={nextHeadId}
              onClick={() => setHeadId(nextHeadId)}
              role="tab"
              type="button"
            >
              {getHeadLabel(nextHeadId)}
            </button>
          ))}
        </div>
      </div>

      <label className="attention-input">
        <span>
          <Trans>Text to inspect</Trans>
        </span>
        <textarea
          aria-label={t`Text to inspect`}
          onChange={(event) => {
            setInput(event.currentTarget.value)
            setSelectedIndex((currentIndex) =>
              Math.min(currentIndex, Math.max(0, tokenLimit - 1)),
            )
            setFocusedKeyIndex(null)
          }}
          rows={3}
          value={input}
        />
      </label>

      <div className="attention-explorer-meta">
        <span>
          <Trans>Head:</Trans> {getHeadLabel(headId)}
        </span>
        <span>{getHeadDescription()}</span>
        <span>
          {hiddenCount > 0
            ? t`Showing ${visibleTokens.length} of ${allTokens.length} tokens.`
            : t`Showing ${visibleTokens.length} tokens.`}
        </span>
      </div>

      {hiddenCount > 0 ? (
        <p className="attention-limit-note">
          <Trans>
            Long input is capped so the lines stay readable. The hidden tokens
            are still in the text box, but this view only draws the first set.
          </Trans>
        </p>
      ) : null}

      <div
        aria-label={t`Causal attention fan`}
        className="attention-fan-viewport"
      >
        <div className="attention-fan-canvas">
          <svg
            aria-hidden="true"
            className="attention-fan-lines"
            preserveAspectRatio="none"
            viewBox="0 0 100 100"
          >
            {weights.map((weight, keyIndex) => {
              if (!queryToken || weight.value === 0) {
                return null
              }

              const queryX = getTokenPosition(queryIndex, visibleTokens.length)
              const keyX = getTokenPosition(keyIndex, visibleTokens.length)
              const isInspected = inspectedIndex === keyIndex
              const opacity = isInspected
                ? 0.95
                : 0.22 + (weight.value / Math.max(maxWeight, 0.01)) * 0.5
              const strokeWidth =
                0.8 + Math.sqrt(weight.value / Math.max(maxWeight, 0.01)) * 5.7

              return (
                <path
                  d={`M ${queryX} 20 C ${queryX} 44, ${keyX} 48, ${keyX} 78`}
                  fill="none"
                  key={`${queryToken.id}-${weight.token.id}`}
                  opacity={opacity}
                  stroke={getAttentionStroke(weight.value, maxWeight)}
                  strokeLinecap="round"
                  strokeWidth={isInspected ? strokeWidth + 1 : strokeWidth}
                />
              )
            })}
          </svg>

          <div
            className="attention-query-chip"
            style={{
              left: `${getTokenPosition(queryIndex, visibleTokens.length)}%`,
            }}
          >
            <span>
              <Trans>Query</Trans>
            </span>
            <strong>{queryToken?.label ?? ''}</strong>
          </div>

          <div className="attention-token-row">
            {visibleTokens.map((token, index) => {
              const weight = weights[index]?.value ?? 0
              const isSelected = index === queryIndex
              const isFuture = index > queryIndex

              return (
                <button
                  aria-label={
                    isFuture
                      ? t`${token.label} is masked for this query`
                      : t`Select ${token.label}, attention ${formatPercent(weight)}`
                  }
                  aria-pressed={isSelected}
                  className="attention-token-button"
                  data-future={isFuture}
                  data-selected={isSelected}
                  key={token.id}
                  onBlur={() => setFocusedKeyIndex(null)}
                  onClick={() => {
                    setSelectedIndex(index)
                    setFocusedKeyIndex(null)
                  }}
                  onFocus={() => setFocusedKeyIndex(index)}
                  onMouseEnter={() => setFocusedKeyIndex(index)}
                  onMouseLeave={() => setFocusedKeyIndex(null)}
                  style={{
                    left: `${getTokenPosition(index, visibleTokens.length)}%`,
                  }}
                  title={
                    isFuture
                      ? t`Future token: masked`
                      : t`${token.label}: ${formatPercent(weight)} attention`
                  }
                  type="button"
                >
                  <span>{truncateLabel(token.label)}</span>
                  <small>{index}</small>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="attention-details">
        <div aria-live="polite" className="attention-inspector">
          <span className="attention-detail-label">
            <Trans>Inspecting</Trans>
          </span>
          <strong>{inspectedWeight?.token.label ?? queryToken?.label}</strong>
          <span>
            {inspectedIndex > queryIndex
              ? t`masked: future token`
              : t`${formatPercent(inspectedWeight?.value ?? 0)} of the query's attention`}
          </span>
        </div>

        <div className="attention-top-list">
          <span className="attention-detail-label">
            <Trans>Strongest keys</Trans>
          </span>
          <ol>
            {topWeights.map((weight) => (
              <li key={weight.token.id}>
                <span>{weight.token.label}</span>
                <strong>{formatPercent(weight.value)}</strong>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
