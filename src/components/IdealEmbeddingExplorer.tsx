import { useId, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import {
  calculateIdealEquation,
  getIdealPlotExtent,
  getIdealWord,
  idealPresets,
} from '../lib/idealEmbeddings'
import type { IdealEquation, IdealPresetId, IdealWordId, Vector2 } from '../lib/idealEmbeddings'
import './IdealEmbeddingExplorer.css'

const ORIGIN: Vector2 = [0, 0]
const PLOT_CENTER = 280
const PLOT_RADIUS = 208

function formatNumber(value: number) {
  return value < 0 ? `−${Math.abs(value)}` : String(value)
}

function formatVector([x, y]: Vector2) {
  return `[${formatNumber(x)}, ${formatNumber(y)}]`
}

export default function IdealEmbeddingExplorer() {
  const { t } = useLingui()
  const id = useId()
  const [presetId, setPresetId] = useState<IdealPresetId>('size')
  const [selectedId, setSelectedId] = useState<IdealWordId>('small-man')
  const [showArithmetic, setShowArithmetic] = useState(false)
  const [equation, setEquation] = useState<IdealEquation>(idealPresets.size.examples[0])
  const preset = idealPresets[presetId]
  const selected = getIdealWord(preset, selectedId)
  const calculation = calculateIdealEquation(preset, equation)
  const { a, b, c, displacement, result, match } = calculation
  const noChange = displacement[0] === 0 && displacement[1] === 0
  const extent = getIdealPlotExtent([
    ...preset.words.map((word) => word.vector),
    ...(showArithmetic ? [result] : []),
  ])
  const scale = PLOT_RADIUS / extent
  const ticks = Array.from(
    { length: Math.floor(extent) * 2 + 1 },
    (_, index) => index - Math.floor(extent),
  )
  const labels: Record<IdealWordId, string> = {
    'small-man': t`small man`,
    'big-man': t`big man`,
    'small-woman': t`small woman`,
    'big-woman': t`big woman`,
    man: t`man`,
    woman: t`woman`,
    king: t`king`,
    queen: t`queen`,
  }
  const horizontalAxis = t`man ← x → woman`
  const verticalAxis = presetId === 'size' ? t`small ← y → big` : t`non-royal ← y → royal`
  const selectedLabel = labels[selectedId]
  const selectedCoordinates = formatVector(selected.vector)
  const resultCoordinates = formatVector(result)
  const equationText = `${labels[a.id]} − ${labels[b.id]} + ${labels[c.id]}`
  const numericEquation = `${formatVector(a.vector)} − ${formatVector(b.vector)} + ${formatVector(c.vector)} = ${resultCoordinates}`

  function plotPoint([x, y]: Vector2): Vector2 {
    return [PLOT_CENTER + x * scale, PLOT_CENTER - y * scale]
  }

  function changePreset(nextId: IdealPresetId) {
    const next = idealPresets[nextId]
    setPresetId(nextId)
    setSelectedId(next.initialWordId)
    setEquation(next.examples[0])
  }

  function chooseExample(next: IdealEquation) {
    setEquation(next)
    setSelectedId(next.a)
  }

  function arrow(from: Vector2, to: Vector2, kind: string, label?: string) {
    if (from[0] === to[0] && from[1] === to[1]) return null

    const [x1, y1] = plotPoint(from)
    const [x2, y2] = plotPoint(to)
    const vertical = x1 === x2
    const onHorizontalAxis = y1 === PLOT_CENTER && y2 === PLOT_CENTER
    const labelOffsetY = onHorizontalAxis && (kind === 'reference' || kind === 'result')
      ? 45
      : kind === 'reference' || kind === 'start' ? 22 : -12

    return (
      <g className={`ideal-arrow ideal-arrow--${kind}`} aria-hidden="true">
        <line
          x1={x1} y1={y1} x2={x2} y2={y2}
          markerEnd={`url(#${id}-${kind})`}
        />
        {label ? (
          <text
            x={(x1 + x2) / 2 + (vertical ? 14 : 0)}
            y={(y1 + y2) / 2 + labelOffsetY}
            textAnchor={vertical ? 'start' : 'middle'}
          >
            {label}
          </text>
        ) : null}
      </g>
    )
  }

  const [selectedX, selectedY] = plotPoint(selected.vector)
  const [resultX, resultY] = plotPoint(result)

  return (
    <section className="ideal-embedding" aria-labelledby={`${id}-title`}>
      <header className="ideal-embedding__header">
        <span className="ideal-embedding__badge"><Trans>Invented coordinates</Trans></span>
        <h3 id={`${id}-title`}><Trans>An ideal embedding space</Trans></h3>
        <p>
          <Trans>
            Here, we choose just two features and give every word a position by hand.
            Each number describes one feature, so the relationships work exactly.
            These are teaching examples, not vectors from a trained model.
          </Trans>
        </p>
      </header>

      <div className="ideal-embedding__presets" role="group" aria-label={t`Choose a meaning space`}>
        <button type="button" aria-pressed={presetId === 'size'} onClick={() => changePreset('size')}>
          <Trans>Size</Trans>
        </button>
        <button type="button" aria-pressed={presetId === 'royalty'} onClick={() => changePreset('royalty')}>
          <Trans>Royalty</Trans>
        </button>
      </div>

      <p className="ideal-embedding__axis-note">
        {presetId === 'size' ? (
          <Trans>Horizontal: man (−1) to woman (+1). Vertical: small (−1) to big (+1).</Trans>
        ) : (
          <Trans>
            Horizontal: man (−1) to woman (+1). Vertical: non-royal (0) to royal (1).
            Here, “man” and “woman” are the non-royal reference words.
          </Trans>
        )}
      </p>

      <div className="ideal-embedding__layout">
        <div className="ideal-embedding__plot">
          <svg
            viewBox="0 0 560 560"
            role="group"
            aria-label={t`An invented meaning space with two labeled axes`}
            aria-describedby={`${id}-plot-description`}
          >
            <defs>
              {['selected', 'start', 'reference', 'displacement', 'result'].map((kind) => (
                <marker key={kind} id={`${id}-${kind}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                  <path className={`ideal-arrowhead ideal-arrowhead--${kind}`} d="M 0 0 L 10 5 L 0 10 z" />
                </marker>
              ))}
            </defs>

            <g aria-hidden="true">
              {ticks.filter((tick) => tick !== 0).map((tick) => {
                const [x, y] = plotPoint([tick, tick])
                return (
                  <g key={tick}>
                    <path className="ideal-grid" d={`M ${x} 64 V 496 M 64 ${y} H 496`} />
                    <text className="ideal-tick" x={x} y={PLOT_CENTER + 23} textAnchor="middle">{formatNumber(tick)}</text>
                    <text className="ideal-tick" x={PLOT_CENTER - 12} y={y - 8} textAnchor="end">{formatNumber(tick)}</text>
                  </g>
                )
              })}
              <path className="ideal-axis" d="M 64 280 H 496 M 280 496 V 64" />
              <path className="ideal-axis" d="m 489 274 7 6 -7 6 M 274 71 l 6 -7 6 7" />
              <text className="ideal-tick" x="266" y="303" textAnchor="end">0</text>
              <text className="ideal-axis-label" x="280" y="540" textAnchor="middle">{horizontalAxis}</text>
              <text className="ideal-axis-label" transform="translate(23 280) rotate(-90)" textAnchor="middle">{verticalAxis}</text>
              <path className="ideal-guides" d={`M ${selectedX} 280 V ${selectedY} H 280`} />
            </g>

            {showArithmetic ? (
              <>
                {arrow(b.vector, c.vector, 'reference', 'B → C')}
                {arrow(ORIGIN, result, 'result', t`Result`)}
                {arrow(ORIGIN, a.vector, 'start', 'A')}
                {arrow(a.vector, result, 'displacement', '+ (C − B)')}
                {selectedId !== a.id && selectedId !== match?.id ? arrow(ORIGIN, selected.vector, 'selected') : null}
              </>
            ) : arrow(ORIGIN, selected.vector, 'selected')}

            {showArithmetic ? (
              <circle className="ideal-result-ring" cx={resultX} cy={resultY} r="15" aria-hidden="true" />
            ) : null}

            {preset.words.map((word) => {
              const [x, y] = plotPoint(word.vector)
              const isSelected = word.id === selectedId
              const isResult = showArithmetic && match?.id === word.id
              const label = labels[word.id]
              const coordinates = formatVector(word.vector)

              return (
                <g
                  key={word.id}
                  className={`ideal-word${isResult ? ' ideal-word--result' : ''}`}
                  role="button"
                  tabIndex={0}
                  aria-label={t`Select ${label}, coordinates ${coordinates}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedId(word.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSelectedId(word.id)
                    }
                  }}
                >
                  <circle className="ideal-word__hit-area" cx={x} cy={y} r="23" />
                  <circle className="ideal-word__dot" cx={x} cy={y} r={isSelected ? 9 : 7} />
                  <text
                    x={x}
                    y={y + (word.vector[1] < 0 ? 32 : -20)}
                    textAnchor={extent > 2 ? word.vector[0] < 0 ? 'end' : 'start' : 'middle'}
                  >
                    {label}
                  </text>
                </g>
              )
            })}

            {showArithmetic && !match ? (
              <g className="ideal-unmatched-result" aria-hidden="true">
                <circle cx={resultX} cy={resultY} r="5" />
                <text x={resultX} y={resultY + (result[1] < 0 ? 32 : -22)} textAnchor="middle">{resultCoordinates}</text>
              </g>
            ) : null}
          </svg>
          <p id={`${id}-plot-description`} className="ideal-embedding__plot-caption">
            {showArithmetic ? (
              <Trans>Read the arrows: start at A, then add the direction from B to C. The result is A − B + C.</Trans>
            ) : (
              <Trans>Select a word to see its vector from the origin. The dotted guides show its two coordinates.</Trans>
            )}
          </p>
        </div>

        <aside className="ideal-embedding__inspector" aria-label={t`Word coordinates`}>
          <label htmlFor={`${id}-selected`}><Trans>Selected word</Trans></label>
          <select id={`${id}-selected`} value={selectedId} onChange={(event) => setSelectedId(event.currentTarget.value as IdealWordId)}>
            {preset.words.map((word) => <option key={word.id} value={word.id}>{labels[word.id]}</option>)}
          </select>
          <output className="ideal-embedding__coordinates" aria-live="polite" aria-atomic="true">
            <strong>{selectedLabel}</strong>
            <span>{selectedCoordinates}</span>
          </output>
          <dl className="ideal-embedding__features">
            <div>
              <dt><Trans>x · man / woman</Trans></dt>
              <dd>{formatNumber(selected.vector[0])} · {selected.vector[0] === -1 ? labels.man : labels.woman}</dd>
            </div>
            <div>
              <dt>{presetId === 'size' ? <Trans>y · size</Trans> : <Trans>y · royal status</Trans>}</dt>
              <dd>
                {formatNumber(selected.vector[1])} · {presetId === 'size'
                  ? selected.vector[1] === -1 ? t`small` : t`big`
                  : selected.vector[1] === 0 ? t`non-royal` : t`royal`}
              </dd>
            </div>
          </dl>
          <p>
            <Trans>The arrow and the point describe the same vector: start at [0, 0] and move by these two numbers.</Trans>
          </p>
          {showArithmetic ? (
            <ul className="ideal-embedding__legend" aria-label={t`Arrow legend`}>
              <li className="ideal-embedding__legend-start"><Trans>A · starting vector</Trans></li>
              <li className="ideal-embedding__legend-displacement"><Trans>C − B · direction to add</Trans></li>
              <li className="ideal-embedding__legend-result"><Trans>A − B + C · result</Trans></li>
            </ul>
          ) : null}
        </aside>
      </div>

      <button
        className="ideal-embedding__math-toggle"
        type="button"
        aria-expanded={showArithmetic}
        aria-controls={`${id}-arithmetic`}
        onClick={() => {
          if (!showArithmetic) setSelectedId(equation.a)
          setShowArithmetic(!showArithmetic)
        }}
      >
        {showArithmetic ? <Trans>Hide vector arithmetic</Trans> : <Trans>Try vector arithmetic</Trans>}
        <span aria-hidden="true">{showArithmetic ? '−' : '+'}</span>
      </button>

      <div id={`${id}-arithmetic`} hidden={!showArithmetic} className="ideal-embedding__arithmetic">
        <h4><Trans>Move a meaning in the same direction</Trans></h4>
        <p><Trans>A − B + C is also A + (C − B). Find the direction from B to C, then take the same step from A.</Trans></p>
        <div className="ideal-embedding__examples" role="group" aria-label={t`Guided equations`}>
          {preset.examples.map((example, index) => (
            <button
              key={index}
              type="button"
              aria-pressed={example.a === equation.a && example.b === equation.b && example.c === equation.c}
              onClick={() => chooseExample(example)}
            >
              {labels[example.a]} − {labels[example.b]} + {labels[example.c]}
            </button>
          ))}
        </div>

        <div className="ideal-embedding__equation-inputs">
          {(['a', 'b', 'c'] as const).map((operand, index) => (
            <label key={operand}>
              <span>{index === 0 ? t`A · Start with` : index === 1 ? t`− B · Subtract` : t`+ C · Add`}</span>
              <select
                value={equation[operand]}
                onChange={(event) => {
                  const wordId = event.currentTarget.value as IdealWordId
                  setEquation({ ...equation, [operand]: wordId })
                  if (operand === 'a') setSelectedId(wordId)
                }}
              >
                {preset.words.map((word) => <option key={word.id} value={word.id}>{labels[word.id]}</option>)}
              </select>
            </label>
          ))}
        </div>

        <div className="ideal-embedding__calculation" aria-live="polite" aria-atomic="true">
          <p className="ideal-embedding__answer">{equationText} = <strong>{match ? labels[match.id] : resultCoordinates}</strong></p>
          <p className="ideal-embedding__numeric">{numericEquation}</p>
          <ol>
            <li><Trans>Start at A:</Trans> <strong>{labels[a.id]}</strong> <span>{formatVector(a.vector)}</span>.</li>
            <li><Trans>Direction from B to C:</Trans> <span>{formatVector(c.vector)} − {formatVector(b.vector)} = {formatVector(displacement)}</span>.</li>
            <li><Trans>Add that direction to A:</Trans> <span>{formatVector(a.vector)} + {formatVector(displacement)} = {resultCoordinates}</span>.</li>
          </ol>
          {noChange ? <p><Trans>No change: B and C are the same word, so the direction is [0, 0]. The result stays at A.</Trans></p> : null}
          {!match ? <p><Trans>No supplied word occupies this position. The result stays at its actual coordinates.</Trans></p> : null}
          <p className="ideal-embedding__takeaway"><Trans>In this invented space, the same step changes the same feature wherever you start.</Trans></p>
        </div>
      </div>
    </section>
  )
}
