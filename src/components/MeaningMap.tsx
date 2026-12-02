import { useId, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './MeaningMap.css'

type Position = { x: number; y: number }
const initialCursor: Position = { x: 0.5, y: 3 }

// Teaching coordinates, deliberately independent of the real embedding model.
const animals = [
  { id: 'ant', size: 1 },
  { id: 'cat', size: 3 },
  { id: 'elephant', size: 5 },
] as const
const rows = [6, 5, 4, 3, 2, 1]
const columns = [0, 1] as const
const challengeTargets: readonly Position[] = [{ x: 1, y: 2 }, { x: 0, y: 6 }]
const origin = { x: 25, y: 86 }
const step = { x: 50, y: 12 }
const plotX = (x: number) => origin.x + x * step.x
const plotY = (y: number) => origin.y - y * step.y

export function MeaningMap() {
  const { t, i18n } = useLingui()
  const id = useId()
  const [selected, setSelected] = useState<{ x: 0 | 1; y: number }>({ x: 0, y: 3 })
  const [showDetails, setShowDetails] = useState(false)
  const [transformed, setTransformed] = useState(false)
  const [challenge, setChallenge] = useState(false)
  const [challengeIndex, setChallengeIndex] = useState<0 | 1>(0)
  const [proposal, setProposal] = useState<Position | null>(null)
  const [cursor, setCursor] = useState<Position | null>(null)
  const placementButton = useRef<HTMLButtonElement>(null)
  const words: Record<string, readonly [string, string]> = {
    ant: [t`ant`, t`ants`],
    cat: [t`cat`, t`cats`],
    elephant: [t`elephant`, t`elephants`],
    rabbit: [t`rabbit`, t`rabbits`],
  }
  const selectedAnimal = animals.find((animal) => animal.size === selected.y)!
  const selectedWord = words[selectedAnimal.id][selected.x]
  const rabbit = words.rabbit[0]
  const rabbits = words.rabbit[1]
  const whale = t`whale`
  const isWhale = challengeIndex === 1
  const targetWord = isWhale ? whale : rabbits
  const target = challengeTargets[challengeIndex]
  const numberFits = proposal !== null && Math.abs(proposal.x - target.x) <= 0.2 + Number.EPSILON
  const sizeFits = proposal !== null && Math.abs(proposal.y - target.y) <= 0.5
  const solved = numberFits && sizeFits
  const vector = challenge ? (solved ? target : cursor ?? proposal) : selected
  const showCategories = !challenge || solved
  const numberLabel = vector?.x === 1 ? t`Plural` : t`Singular`
  const format = (value: number) => i18n.number(value, { maximumFractionDigits: 2 })
  const sizeLabels: Record<number, string> = {
    1: t`Very small`,
    2: t`Small`,
    3: t`Medium`,
    4: t`Large`,
    5: t`Very large`,
    6: t`Largest`,
  }
  let feedbackText = ''
  if (solved) {
    feedbackText = isWhale
      ? showDetails
        ? t`Exactly! Whale is at [0, 6]. Compared with elephant at [0, 5], only the size coordinate changes.`
        : t`Exactly! One large whale belongs above elephant in the singular column. The size changes; the word stays singular.`
      : showDetails
        ? t`Exactly! [0, 2] becomes [1, 2]. Move horizontally to plural; the animal's size stays the same.`
        : t`Exactly! “Rabbits” belongs to the right of “rabbit”, at the same height. The word becomes plural; the animal's size stays the same.`
  } else if (proposal) {
    const hints: string[] = []
    if (!numberFits) {
      const direction = proposal.x < target.x ? t`Move right` : t`Move left`
      hints.push(isWhale
        ? t`${direction} toward the singular column. “Whale” names one animal.`
        : t`${direction} toward the plural column. “Rabbits” names several animals.`)
    }
    if (!sizeFits) {
      const direction = proposal.y < target.y ? t`Move up` : t`Move down`
      hints.push(isWhale
        ? t`${direction} until you are one size step above “elephant”. We chose a large whale for this map.`
        : t`${direction} until you are level with “rabbit”. Each rabbit stays the same size when there are several.`)
    }
    feedbackText = hints.join(' ')
  }

  function startWord(index: 0 | 1) {
    setChallengeIndex(index)
    setProposal(null)
    setCursor(null)
    requestAnimationFrame(() => placementButton.current?.focus())
  }

  function placeWord(event: MouseEvent<HTMLButtonElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const position = event.detail === 0 ? cursor ?? proposal ?? initialCursor : {
      x: ((event.clientX - bounds.left) / bounds.width * 100 - plotX(0)) / step.x,
      y: (plotY(0) - (event.clientY - bounds.top) / bounds.height * 100) / step.y,
    }
    setProposal(position)
    setCursor(null)
  }

  function moveCursor(event: KeyboardEvent<HTMLButtonElement>) {
    const position = cursor ?? proposal ?? initialCursor
    let { x, y } = position
    switch (event.key) {
      case 'ArrowLeft': x -= 0.1; break
      case 'ArrowRight': x += 0.1; break
      case 'ArrowUp': y += 0.25; break
      case 'ArrowDown': y -= 0.25; break
      default: return
    }
    event.preventDefault()
    setCursor({
      x: Math.max(-origin.x / step.x, Math.min((100 - origin.x) / step.x, x)),
      y: Math.max((origin.y - 100) / step.y, Math.min(origin.y / step.y, y)),
    })
  }

  const marker = !solved && (cursor ?? proposal)
  return (
    <section className="meaning-map" aria-labelledby={`${id}-title`}>
      <header className="meaning-map-header">
        <h3 id={`${id}-title`}><Trans>A simplified meaning map</Trans></h3>
        <p><Trans>On our first axis, “elephant” lands in the same spot as “cat”. Both words name one animal. Let’s keep that axis running from left to right, with singular on the left and plural on the right.</Trans></p>
        <p><Trans>Now add a second axis for the size of one animal. An elephant is bigger than a cat, so “elephant” goes higher up. Each word now has a vector with two numbers. The first gives its place from left to right, and the second gives its height.</Trans></p>
        <label className="meaning-map-overlay-toggle">
          <input type="checkbox" checked={showDetails}
            onChange={(event) => setShowDetails(event.currentTarget.checked)} />
          <span><Trans>Show grid and vectors</Trans></span>
        </label>
      </header>

      <div className="meaning-map-layout">
        <div>
          <p className="meaning-map-axis-title"><Trans>Size of one animal</Trans> <span aria-hidden="true">↑</span></p>
          <div className="meaning-map-plot" role="group" aria-label={t`Animal meaning map: singular or plural horizontally, size vertically`}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <marker id={`${id}-vector`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#276b91" />
                </marker>
                <marker id={`${id}-change`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#946019" />
                </marker>
              </defs>
              {showDetails && rows.map((y) => <line className="meaning-map-gridline" key={y} x1="18" x2="89" y1={plotY(y)} y2={plotY(y)} />)}
              <path className="meaning-map-axis" d="M 25 8 V 86 H 91" />
              {showDetails && <line className="meaning-map-gridline" x1="75" x2="75" y1="8" y2="86" />}
              {showDetails && vector && <line className="meaning-map-vector-arrow" x1="25" y1="86" x2={plotX(vector.x)} y2={plotY(vector.y)} markerEnd={`url(#${id}-vector)`} />}
              {showDetails && ((!challenge && transformed) || (solved && !isWhale)) && (
                <line className="meaning-map-change-arrow"
                  x1={solved || selected.x === 1 ? 28 : 72}
                  x2={solved || selected.x === 1 ? 72 : 28}
                  y1={plotY(solved ? 2 : selected.y) + 5}
                  y2={plotY(solved ? 2 : selected.y) + 5}
                  markerEnd={`url(#${id}-change)`} />
              )}
              {showDetails && challenge && isWhale && solved && (
                <line className="meaning-map-change-arrow"
                  x1="20" x2="20" y1={plotY(5)} y2={plotY(6)}
                  markerEnd={`url(#${id}-change)`} />
              )}
              {showDetails && <circle cx="25" cy="86" r="0.8" fill="#596066" />}
            </svg>
            <span className="meaning-map-size-end meaning-map-large"><Trans>Large</Trans></span>
            <span className="meaning-map-size-end meaning-map-small"><Trans>Small</Trans></span>
            {showDetails && rows.map((y) => <span className="meaning-map-tick" key={y} style={{ top: `${plotY(y)}%` }}>{y}</span>)}
            {showDetails && <span className="meaning-map-origin"><Trans>Origin</Trans> [0, 0]</span>}
            {rows.flatMap((y) => columns.map((x) => {
              const animal = animals.find((item) => item.size === y)
              let word = animal ? words[animal.id][x] : ''
              if (challenge && y === 2 && (x === 0 || isWhale || solved)) word = words.rabbit[x]
              if (challenge && isWhale && solved && x === target.x && y === target.y) word = whale
              if (!word) return null
              const style = { left: `${plotX(x)}%`, top: `${plotY(y)}%` }
              const point = <>
                <span className="meaning-map-word">{word}</span>
                <span className="meaning-map-dot" aria-hidden="true" />
              </>
              if (challenge) return (
                <span key={word} className="meaning-map-point" style={style}
                  data-active={solved && x === target.x && y === target.y}>{point}</span>
              )
              const active = selected.x === x && selected.y === y
              return (
                <button key={word} type="button" className="meaning-map-point" style={style}
                  aria-label={showDetails ? t`Select ${word}: [${x}, ${y}]` : t`Select ${word}`}
                  aria-pressed={active} data-active={active}
                  onClick={() => {
                    setTransformed(selected.y === y && selected.x !== x)
                    setSelected({ x, y })
                  }}>{point}</button>
              )
            }))}
            {challenge && <>
              {marker && <span aria-hidden="true" className="meaning-map-cursor"
                style={{ left: `${plotX(marker.x)}%`, top: `${plotY(marker.y)}%` }} />}
              <button ref={placementButton} type="button" className="meaning-map-placement"
                aria-label={t`Place ${targetWord} on the map`} aria-describedby={`${id}-instructions`}
                aria-disabled={solved} tabIndex={solved ? -1 : 0}
                onClick={solved ? undefined : placeWord} onKeyDown={solved ? undefined : moveCursor}
                onFocus={event => {
                  if (!solved && event.currentTarget.matches(':focus-visible')) setCursor(proposal ?? initialCursor)
                }}
                onBlur={() => setCursor(null)} />
            </>}
            <span className="meaning-map-column" style={{ left: '25%' }}>{showDetails && '0 · '}<Trans>Singular</Trans></span>
            <span className="meaning-map-column" style={{ left: '75%' }}>{showDetails && '1 · '}<Trans>Plural</Trans></span>
          </div>
          <p className="meaning-map-hint">{showDetails
            ? <Trans>0 and 1 are category labels, not counts of animals. Size scores are invented for this example.</Trans>
            : <Trans>Turn on “Show grid and vectors” to reveal the numbers behind each position.</Trans>}</p>
        </div>

        <aside className="meaning-map-details" aria-labelledby={`${id}-step`}>
          <h4 id={`${id}-step`}>{challenge ? <Trans>2. Place a new word</Trans> : <Trans>1. Explore the map</Trans>}</h4>
          {challenge ? (
            <div>
              <p>{isWhale
                ? <Trans>Where would you place one large whale?</Trans>
                : <Trans>Here is “{rabbit}”. Where does “{rabbits}” belong?</Trans>}</p>
              <p id={`${id}-instructions`}><Trans>Click or tap anywhere on the map. With a keyboard, move the cursor with the arrow keys and place the word with Enter or Space.</Trans></p>
            </div>
          ) : <p><Trans>Select “cat”, then “elephant”. You move up. Now select “elephants”. Which way did you move, and why?</Trans></p>}

          <div className="meaning-map-readout" aria-live="polite" aria-atomic="true">
            <strong>{challenge ? targetWord : selectedWord}</strong>
            {cursor ? <p><Trans>Cursor at [{format(cursor.x)}, {format(cursor.y)}]</Trans></p>
              : vector ? <>
                {showDetails && <div className="meaning-map-vector">
                  [<span>{format(vector.x)}</span>, <span>{format(vector.y)}</span>]
                </div>}
                {showCategories ? showDetails ? <dl>
                  <div><dt><Trans>First number</Trans></dt><dd>{vector.x} · {numberLabel}</dd></div>
                  <div><dt><Trans>Second number</Trans></dt><dd><Trans>Size: {vector.y}</Trans></dd></div>
                </dl> : <p>{numberLabel} · {sizeLabels[vector.y]}</p>
                  : <p><Trans>The ring marks your guess. Try another spot.</Trans></p>}
              </> : <p><Trans>Choose a position on the map.</Trans></p>}
          </div>

          {challenge ? (
            <p className="meaning-map-feedback" role="status" data-success={solved}>{feedbackText}</p>
          ) : (
            <p className="meaning-map-feedback" role="status">{showDetails
              ? transformed
                ? <Trans>The first number changes; the second stays the same. The horizontal arrow represents the change in word form.</Trans>
                : <Trans>The blue arrow runs from the origin to the word's position. Its two coordinates are the word's vector.</Trans>
              : <Trans>Singular and plural words sit side by side. Their height stays the same because the size of one animal has not changed.</Trans>}</p>
          )}
          <div className="meaning-map-footer">
            {challenge && (
              <div className="meaning-map-challenge-actions">
                {solved && !isWhale && <button type="button" onClick={() => startWord(1)}><Trans>Next word</Trans></button>}
                <button type="button" className="meaning-map-secondary" onClick={() => startWord(0)}><Trans>Restart challenge</Trans></button>
              </div>
            )}
            <button className="meaning-map-mode" type="button" onClick={() => {
              if (!challenge) startWord(0)
              else {
                setProposal(null)
                setCursor(null)
              }
              setChallenge(!challenge)
            }}>{challenge ? <Trans>Back to exploration</Trans> : <Trans>Try it yourself</Trans>}</button>
          </div>
        </aside>
      </div>
      <p className="meaning-map-footnote"><Trans>We chose two axes we could name. A real language model can learn a vector with many thousands of dimensions for each token. Clues about meaning can be spread across many numbers, so it’s often hard to say what a single dimension means on its own.</Trans></p>
    </section>
  )
}
