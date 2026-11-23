import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useLingui } from '@lingui/react/macro'
import { isWheelEndToken } from '../lib/predictionPrompt'
import { getWheelOptions } from '../lib/predictionOptions'
import type { PredictionOption } from '../lib/predictionOptions'

const WHEEL_SIZE = 360
const WHEEL_CENTER = WHEEL_SIZE / 2
const WHEEL_RADIUS = 154
// Match the token chips in TokenizationDemo.css, including their text and borders.
const COLORS = [
  { fill: '#edf3e7', ink: '#324727', border: '#bdc7b2' },
  { fill: '#e9f1f7', ink: '#244e70', border: '#b9cddd' },
  { fill: '#fbf2d5', ink: '#69501d', border: '#dfc98c' },
  { fill: '#f6e8e2', ink: '#793f30', border: '#d8b7ae' },
  { fill: '#eee8f5', ink: '#5c447a', border: '#cbbddd' },
]
const EMPTY_OPTIONS = [
  { id: 'empty-1', probability: 0.34, token: '' },
  { id: 'empty-2', probability: 0.24, token: '' },
  { id: 'empty-3', probability: 0.18, token: '' },
  { id: 'empty-4', probability: 0.14, token: '' },
  { id: 'empty-5', probability: 0.1, token: '' },
].map((option, index) => ({
  ...option,
  colors: COLORS[index],
  wheelProbability: option.probability,
  wheelPercentage: option.probability * 100,
  wheelShare: option.probability,
}))

function displayToken(token: string) {
  return token
    .replace(/ /g, '·')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t') || '∅'
}

function point(angle: number, radius: number) {
  const radians = ((angle - 90) * Math.PI) / 180
  return {
    x: WHEEL_CENTER + radius * Math.cos(radians),
    y: WHEEL_CENTER + radius * Math.sin(radians),
  }
}

function slicePath(startAngle: number, endAngle: number) {
  // A single SVG arc cannot draw a complete circle.
  if (endAngle - startAngle >= 359.9999) {
    return `M ${WHEEL_CENTER} ${WHEEL_CENTER - WHEEL_RADIUS} A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 1 1 ${WHEEL_CENTER} ${WHEEL_CENTER + WHEEL_RADIUS} A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 1 1 ${WHEEL_CENTER} ${WHEEL_CENTER - WHEEL_RADIUS} Z`
  }
  const start = point(startAngle, WHEEL_RADIUS)
  const end = point(endAngle, WHEEL_RADIUS)
  return `M ${WHEEL_CENTER} ${WHEEL_CENTER} L ${start.x} ${start.y} A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 ${endAngle - startAngle > 180 ? 1 : 0} 1 ${end.x} ${end.y} Z`
}

type PredictionWheelProps = {
  busy: boolean
  disabled: boolean
  onPredict: () => void
  onSelect: (option: PredictionOption) => void
  options: PredictionOption[]
}

export function PredictionWheel({ busy, disabled, onPredict, onSelect, options }: PredictionWheelProps) {
  const { t, i18n } = useLingui()
  const containerRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const restoreFocusRef = useRef<'wheel' | 'list' | 'predict' | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const empty = options.length === 0
  const unavailable = busy || disabled
  const predictDisabled = busy || (!disabled && !empty)
  const listFormat = useMemo(() => new Intl.NumberFormat(i18n.locale, {
    style: 'percent', maximumFractionDigits: 2,
  }), [i18n.locale])
  const wheelFormat = useMemo(() => new Intl.NumberFormat(i18n.locale, {
    style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1,
  }), [i18n.locale])
  const sortedOptions = useMemo(() => [...options].sort((a, b) => b.probability - a.probability), [options])
  const wheelOptions = useMemo(() => getWheelOptions(sortedOptions).map((option, index) => ({
    ...option, colors: COLORS[index],
  })), [sortedOptions])
  const wheelColors = useMemo(() => new Map(wheelOptions.map((option) => [option.id, option.colors])), [wheelOptions])
  const slices = useMemo(() => {
    let cursor = 0
    const visible = empty ? EMPTY_OPTIONS : wheelOptions
    return visible.map((option, index) => {
      const startAngle = cursor
      cursor = index === visible.length - 1 ? 360 : cursor + option.wheelShare * 360
      const angle = (startAngle + cursor) / 2
      return {
        ...option,
        label: point(angle, 110),
        // Narrow wedges need radial labels; keep the text upright on either side.
        rotation: option.wheelShare < 0.14 ? angle > 180 ? angle - 270 : angle - 90 : 0,
        path: slicePath(startAngle, cursor),
      }
    })
  }, [wheelOptions, empty])

  useEffect(() => {
    setActiveId(null)
    if (listRef.current) listRef.current.scrollTop = 0
  }, [options])

  useEffect(() => {
    if (!busy && restoreFocusRef.current) {
      // Successful predictions move keyboard focus to a token; Predict is now disabled.
      const selector = unavailable || empty
        ? '.next-token-wheel__predict:not(:disabled)'
        : restoreFocusRef.current === 'list'
          ? '.next-token-options button:not(:disabled)'
          : '.next-token-wheel [role="button"]'
      restoreFocusRef.current = null
      const target = containerRef.current?.querySelector<HTMLElement | SVGGElement>(selector)
        ?? containerRef.current?.querySelector<HTMLButtonElement>('.next-token-wheel__predict:not(:disabled)')
      target?.focus({ preventScroll: true })
    }
  }, [options, unavailable, busy, empty])

  function selectOption(option: PredictionOption, focusTarget: 'wheel' | 'list' | null) {
    if (unavailable || empty) return
    restoreFocusRef.current = focusTarget
    onSelect(option)
  }

  return (
    <div
      className="next-token-results"
      data-empty={empty}
      ref={containerRef}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          restoreFocusRef.current = null
          setActiveId(null)
        }
      }}
    >
      <div className="next-token-wheel-wrap">
        <button
          aria-busy={busy}
          aria-label={busy ? t`Predicting...` : t`Predict`}
          className="next-token-wheel__predict"
          disabled={predictDisabled}
          onClick={(event) => {
            restoreFocusRef.current = event.detail === 0 ? 'predict' : null
            onPredict()
          }}
          type="button"
        >
          {!predictDisabled ? t`Predict` : null}
        </button>
        <svg
          aria-busy={busy}
          aria-label={t`Next-token choices with enlarged small slices`}
          className="next-token-wheel"
          data-disabled={unavailable && !empty}
          data-empty={empty}
          role="group"
          viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
        >
          <circle className="next-token-wheel__rim" cx={WHEEL_CENTER} cy={WHEEL_CENTER} r={WHEEL_RADIUS + 5} />
          {slices.map((slice) => {
            const token = isWheelEndToken(slice.token) ? t`End of text` : displayToken(slice.token)
            const probability = wheelFormat.format(slice.wheelPercentage / 100)
            const accessibleLabel = t`Add ${token}, ${probability} among the displayed tokens`

            return (
              <g
                aria-disabled={empty ? undefined : unavailable}
                aria-hidden={empty || undefined}
                aria-label={empty ? undefined : accessibleLabel}
                className="next-token-wheel__option"
                data-active={!unavailable && slice.id === activeId}
                key={slice.id}
                onClick={(event) => selectOption(slice, event.detail === 0 ? 'wheel' : null)}
                onFocus={() => setActiveId(slice.id)}
                onKeyDown={(event) => {
                  if (!empty && !unavailable && !event.repeat && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault()
                    selectOption(slice, 'wheel')
                  }
                }}
                onPointerEnter={() => { if (!empty && !unavailable) setActiveId(slice.id) }}
                onPointerLeave={(event) => {
                  if (!event.currentTarget.contains(document.activeElement)) setActiveId(null)
                }}
                role={empty ? undefined : 'button'}
                style={{
                  '--slice-ink': slice.colors.ink,
                  '--slice-border': slice.colors.border,
                } as CSSProperties}
                tabIndex={!empty && !unavailable ? 0 : undefined}
              >
                {!empty && <title>{accessibleLabel}</title>}
                <path className="next-token-wheel__slice" d={slice.path} fill={slice.colors.fill} />
                {!empty && (
                  <foreignObject
                    aria-hidden="true"
                    className="next-token-wheel__label"
                    height="32"
                    width="72"
                    x={slice.label.x - 36}
                    y={slice.label.y - 16}
                    transform={`rotate(${slice.rotation} ${slice.label.x} ${slice.label.y})`}
                  >
                    <div className="next-token-wheel__label-content">
                      <span className="next-token-wheel__token">{token}</span>
                      <span className="next-token-wheel__probability">{probability}</span>
                    </div>
                  </foreignObject>
                )}
              </g>
            )
          })}
        </svg>
      </div>
      {!empty && (
        <div className="next-token-list">
          <p className="next-token-list__heading">{t`Tokens · original probabilities`}</p>
          <ul aria-label={t`Wheel tokens and other tokens with at least 0.25% probability`} className="next-token-options" ref={listRef}>
            {sortedOptions.map((option) => {
              const token = isWheelEndToken(option.token) ? t`End of text` : displayToken(option.token)
              const probability = listFormat.format(option.probability)
              const colors = wheelColors.get(option.id)
              return (
                <li key={option.id}>
                  <button
                    aria-label={t`Add ${token}, ${probability}`}
                    data-active={!unavailable && option.id === activeId}
                    disabled={unavailable}
                    onClick={(event) => selectOption(option, event.detail === 0 ? 'list' : null)}
                    onFocus={() => setActiveId(option.id)}
                    onPointerEnter={() => { if (!unavailable) setActiveId(option.id) }}
                    onPointerLeave={(event) => {
                      if (document.activeElement !== event.currentTarget) setActiveId(null)
                    }}
                    style={{
                      '--option-color': colors?.fill ?? '#b4ada3',
                      '--option-background': colors?.fill ?? '#f5eee4',
                      '--option-ink': colors?.ink ?? '#273039',
                      '--option-border': colors?.border ?? '#b4ada3',
                    } as CSSProperties}
                    title={token}
                    type="button"
                  >
                    <span aria-hidden="true" className="next-token-swatch" />
                    <span className="next-token-option-text">{token}</span>
                    <strong>{probability}</strong>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
