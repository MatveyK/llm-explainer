import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useLingui } from '@lingui/react/macro'

export type PredictionOption = {
  color: string
  id: string
  isOther?: boolean
  probability: number
  token: string
}

const WHEEL_SIZE = 360
const WHEEL_CENTER = WHEEL_SIZE / 2
const WHEEL_RADIUS = 154
const LABEL_HEIGHT = 44
const LABEL_STEP = 52
const EMPTY_OPTIONS: PredictionOption[] = [
  { id: 'empty-1', color: '#e4c5b9', probability: 0.34, token: '' },
  { id: 'empty-2', color: '#c2d7e5', probability: 0.24, token: '' },
  { id: 'empty-3', color: '#c6dad2', probability: 0.18, token: '' },
  { id: 'empty-4', color: '#eadcb0', probability: 0.14, token: '' },
  { id: 'empty-5', color: '#d6cbe6', probability: 0.1, token: '' },
]

function formatProbability(value: number) {
  return value >= 0.1 ? `${Math.round(value * 100)}%` : `${(value * 100).toFixed(1)}%`
}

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
  const radius = WHEEL_RADIUS
  const center = WHEEL_CENTER
  // A single SVG arc cannot draw a complete circle.
  if (endAngle - startAngle >= 359.9999) {
    return `M ${center} ${center - radius} A ${radius} ${radius} 0 1 1 ${center} ${center + radius} A ${radius} ${radius} 0 1 1 ${center} ${center - radius} Z`
  }
  const start = point(startAngle, radius)
  const end = point(endAngle, radius)
  return `M ${center} ${center} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${endAngle - startAngle > 180 ? 1 : 0} 1 ${end.x} ${end.y} Z`
}

function layoutChoices(angles: number[], width: number) {
  const compact = width < 640
  const labelWidth = compact ? width - 48 : width < 760 ? 132 : 156
  const wheelSize = compact ? Math.min(width, 360) : Math.min(440, width - 2 * (labelWidth + 24))
  const wheelScale = wheelSize / WHEEL_SIZE
  const height = compact
    ? wheelSize + (angles.length ? 24 + angles.length * LABEL_STEP + 8 : 16)
    : Math.max(460, angles.length * LABEL_STEP + 32)
  const wheelX = (width - wheelSize) / 2
  const wheelY = compact ? 0 : (height - wheelSize) / 2
  const labels = angles.map((angle, index) => {
    const anchor = point(angle, WHEEL_RADIUS + 3)
    const elbow = point(angle, WHEEL_RADIUS + 14)
    return {
      index,
      left: anchor.x < WHEEL_CENTER,
      x: compact ? 24 : anchor.x < WHEEL_CENTER ? 0 : width - labelWidth,
      y: compact ? wheelSize + 24 + index * LABEL_STEP + LABEL_HEIGHT / 2 : wheelY + anchor.y * wheelScale,
      anchor: { x: wheelX + anchor.x * wheelScale, y: wheelY + anchor.y * wheelScale },
      elbow: { x: wheelX + elbow.x * wheelScale, y: wheelY + elbow.y * wheelScale },
      path: '',
    }
  })

  for (const left of [true, false]) {
    const group = labels.filter((label) => label.left === left)
    if (!compact) {
      group.sort((a, b) => a.anchor.y - b.anchor.y)
      let previous = 24 - LABEL_STEP
      for (const label of group) {
        label.y = Math.max(24, previous + LABEL_STEP, label.y)
        previous = label.y
      }
      let next = height - 24 + LABEL_STEP
      for (const label of [...group].reverse()) {
        label.y = Math.min(label.y, next - LABEL_STEP, height - 24)
        next = label.y
      }
    }
    group.forEach((label, index) => {
      const endX = compact
        ? left ? label.x : label.x + labelWidth
        : left ? label.x + labelWidth : label.x
      const dx = endX - label.elbow.x
      const dy = label.y - label.elbow.y
      const cx = width / 2
      const cy = wheelY + wheelSize / 2
      const projection = Math.max(0, Math.min(1,
        ((cx - label.elbow.x) * dx + (cy - label.elbow.y) * dy) / (dx * dx + dy * dy || 1),
      ))
      const crossesWheel = Math.hypot(
        label.elbow.x + projection * dx - cx,
        label.elbow.y + projection * dy - cy,
      ) < (WHEEL_RADIUS + 6) * wheelScale
      // Route around the wheel when labels spread far from a crowded cluster.
      // On phones, these lanes also connect the list beneath the wheel.
      const gutterX = compact
        ? left ? 6 + index * 2 : width - 6 - index * 2
        : left ? wheelX - 8 - index * 2 : wheelX + wheelSize + 8 + index * 2
      label.path = [
        `M ${label.anchor.x} ${label.anchor.y}`,
        `L ${label.elbow.x} ${label.elbow.y}`,
        ...(compact || crossesWheel ? [`L ${gutterX} ${label.elbow.y}`, `L ${gutterX} ${label.y}`] : []),
        `L ${endX} ${label.y}`,
      ].join(' ')
    })
  }
  return { labels, labelWidth, wheelSize, wheelX, wheelY, height }
}

type PredictionWheelProps = {
  busy: boolean
  disabled: boolean
  onPredict: () => void
  onSelect: (option: PredictionOption) => void
  options: PredictionOption[]
}

export function PredictionWheel({ busy, disabled, onPredict, onSelect, options }: PredictionWheelProps) {
  const { t } = useLingui()
  const containerRef = useRef<HTMLDivElement>(null)
  const restoreFocusRef = useRef<'wheel' | 'list' | null>(null)
  const [width, setWidth] = useState(820)
  const [activeId, setActiveId] = useState<string | null>(null)
  const otherLabel = t`Other tokens`
  const empty = options.length === 0
  const slices = useMemo(() => {
    let cursor = 0
    return (empty ? EMPTY_OPTIONS : options).map((option) => {
      const startAngle = cursor
      cursor += option.probability * 360
      return {
        ...option,
        angle: (startAngle + cursor) / 2,
        label: point((startAngle + cursor) / 2, 105),
        path: slicePath(startAngle, cursor),
        displayToken: option.isOther ? otherLabel : displayToken(option.token),
      }
    })
  }, [options, otherLabel, empty])
  const layout = useMemo(() => layoutChoices(empty ? [] : slices.map((slice) => slice.angle), width), [slices, width, empty])
  const predictButtonSize = Math.max(88, layout.wheelSize * 100 / WHEEL_SIZE)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const resize = () => setWidth(Math.max(240, container.getBoundingClientRect().width))
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    setActiveId(null)
    if (!disabled && restoreFocusRef.current) {
      const selector = restoreFocusRef.current === 'list'
        ? '.next-token-options button:not(:disabled)'
        : '.next-token-wheel [role="button"]'
      restoreFocusRef.current = null
      containerRef.current?.querySelector<HTMLElement | SVGGElement>(selector)?.focus({ preventScroll: true })
    }
  }, [options, disabled])

  function selectOption(option: PredictionOption, focusTarget: 'wheel' | 'list' | null) {
    if (option.isOther || disabled || empty) return
    restoreFocusRef.current = focusTarget
    onSelect(option)
  }

  return (
    <div
      className="next-token-wheel-wrap"
      ref={containerRef}
      style={{ height: layout.height }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          restoreFocusRef.current = null
          setActiveId(null)
        }
      }}
    >
      <button
        aria-busy={busy}
        className="next-token-wheel__predict"
        disabled={busy}
        onClick={onPredict}
        style={{
          width: predictButtonSize,
          height: predictButtonSize,
          left: layout.wheelX + layout.wheelSize / 2,
          top: layout.wheelY + layout.wheelSize / 2,
        }}
        type="button"
      >
        {busy ? t`Predicting...` : t`Predict`}
      </button>
      {!empty && (
        <svg
          aria-hidden="true"
          className="next-token-connections"
          data-disabled={disabled}
          viewBox={`0 0 ${width} ${layout.height}`}
        >
          {slices.map((slice, index) => (
            <path
              className="next-token-wheel__leader"
              d={layout.labels[index].path}
              data-active={slice.id === activeId}
              key={slice.id}
              style={{ '--slice-color': slice.color } as CSSProperties}
            />
          ))}
        </svg>
      )}
      <svg
        aria-busy={busy}
        aria-label={t`Next-token choices`}
        className="next-token-wheel"
        data-disabled={disabled && !empty}
        data-empty={empty}
        role="group"
        style={{ width: layout.wheelSize, height: layout.wheelSize, left: layout.wheelX, top: layout.wheelY }}
        viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
      >
        <circle className="next-token-wheel__rim" cx={WHEEL_CENTER} cy={WHEEL_CENTER} r={WHEEL_RADIUS + 5} />
        {slices.map((slice) => {
          const canSelect = !empty && !slice.isOther
          const token = slice.displayToken
          const probability = formatProbability(slice.probability)
          const accessibleLabel = slice.isOther
            ? t`${token}: ${probability}. Other possible tokens, grouped together.`
            : t`Add ${token}, ${probability}`

          return (
            <g
              aria-disabled={canSelect ? disabled : undefined}
              aria-hidden={empty || undefined}
              aria-label={empty ? undefined : accessibleLabel}
              className="next-token-wheel__option"
              data-active={slice.id === activeId}
              key={slice.id}
              onClick={(event) => selectOption(slice, event.detail === 0 ? 'wheel' : null)}
              onFocus={() => setActiveId(slice.id)}
              onKeyDown={(event) => {
                if (canSelect && !disabled && !event.repeat && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  selectOption(slice, 'wheel')
                }
              }}
              onPointerEnter={() => { if (!empty && !disabled) setActiveId(slice.id) }}
              onPointerLeave={(event) => {
                if (!event.currentTarget.contains(document.activeElement)) setActiveId(null)
              }}
              role={canSelect ? 'button' : empty ? undefined : 'img'}
              style={{ '--slice-ink': slice.isOther || slice.color === '#e2b84f' ? '#302a1d' : '#fffdfa' } as CSSProperties}
              tabIndex={canSelect && !disabled ? 0 : undefined}
            >
              {!empty && <title>{accessibleLabel}</title>}
              <path className="next-token-wheel__slice" d={slice.path} fill={slice.color} />
              {!empty && slice.probability >= 0.07 && (
                <text
                  aria-hidden="true"
                  className="next-token-wheel__label"
                  dominantBaseline="middle"
                  textAnchor="middle"
                  x={slice.label.x}
                  y={slice.label.y}
                >
                  {probability}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {!empty && (
        <ul aria-label={t`Next-token choices`} className="next-token-options">
          {slices.map((option, index) => {
            const token = option.displayToken
            const probability = formatProbability(option.probability)
            return (
              <li
                key={option.id}
                style={{
                  left: layout.labels[index].x,
                  top: layout.labels[index].y - LABEL_HEIGHT / 2,
                  width: layout.labelWidth,
                }}
              >
                <button
                  aria-label={option.isOther
                    ? t`${token}: ${probability}. Other possible tokens, grouped together.`
                    : t`Add ${token}, ${probability}`}
                  data-active={option.id === activeId}
                  disabled={disabled || option.isOther}
                  onClick={(event) => selectOption(option, event.detail === 0 ? 'list' : null)}
                  onFocus={() => setActiveId(option.id)}
                  onPointerEnter={() => { if (!disabled) setActiveId(option.id) }}
                  onPointerLeave={(event) => {
                    if (document.activeElement !== event.currentTarget) setActiveId(null)
                  }}
                  style={{ '--option-color': option.color } as CSSProperties}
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
      )}
    </div>
  )
}
