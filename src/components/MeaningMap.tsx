import { useId, useRef, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './MeaningMap.css'

type Position = { x: 0 | 1; y: number }
type Feedback = 'pending' | 'number' | 'size' | 'both' | 'correct'

// Teaching coordinates, deliberately independent of the real embedding model.
const animals = [
  { id: 'ant', size: 1 },
  { id: 'cat', size: 3 },
  { id: 'elephant', size: 5 },
] as const
const rows = [6, 5, 4, 3, 2, 1]
const columns = [0, 1] as const
const challengeTargets: readonly Position[] = [{ x: 1, y: 2 }, { x: 0, y: 6 }]
const plotX = (x: number) => 25 + x * 50
const plotY = (y: number) => 86 - y * 12

export function MeaningMap() {
  const { t } = useLingui()
  const id = useId()
  const stepHeading = useRef<HTMLHeadingElement>(null)
  const [selected, setSelected] = useState<Position>({ x: 0, y: 3 })
  const [showDetails, setShowDetails] = useState(false)
  const [transformed, setTransformed] = useState(false)
  const [challenge, setChallenge] = useState(false)
  const [challengeIndex, setChallengeIndex] = useState<0 | 1>(0)
  const [proposal, setProposal] = useState<Position | null>(null)
  const [feedback, setFeedback] = useState<Feedback>('pending')
  const solved = feedback === 'correct'
  const words: Record<string, readonly [string, string]> = {
    ant: [t`ant`, t`ants`],
    cat: [t`cat`, t`cats`],
    elephant: [t`elephant`, t`elephants`],
    rabbit: [t`rabbit`, t`rabbits`],
  }
  const selectedAnimal = animals.find((animal) => animal.size === selected.y)!
  const selectedWord = words[selectedAnimal.id][selected.x]
  const vector = challenge ? proposal : selected
  const numberLabel = vector?.x === 1 ? t`Plural` : t`Singular`
  const rabbit = words.rabbit[0]
  const rabbits = words.rabbit[1]
  const whale = t`whale`
  const isWhale = challengeIndex === 1
  const targetWord = isWhale ? whale : rabbits
  const target = challengeTargets[challengeIndex]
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
  } else if (proposal && feedback !== 'pending') {
    const questions: string[] = []
    if (feedback === 'size' || feedback === 'both') {
      // Compare with the nearest known animal crossed by the attempted placement.
      const comparison = animals
        .filter((animal) => proposal.y > target.y
          ? animal.size > target.y && animal.size < proposal.y
          : animal.size < target.y && animal.size > proposal.y)
        .sort((a, b) => Math.abs(a.size - proposal.y) - Math.abs(b.size - proposal.y))[0]
      const comparisonNames = { ant: t`an ant`, cat: t`a cat`, elephant: t`an elephant` }
      if (comparison) {
        const comparisonAnimal = comparisonNames[comparison.id]
        questions.push(proposal.y > target.y
          ? isWhale
            ? t`Is a whale really bigger than ${comparisonAnimal}?`
            : t`Is a rabbit really bigger than ${comparisonAnimal}?`
          : isWhale
            ? t`Is a whale really smaller than ${comparisonAnimal}?`
            : t`Is a rabbit really smaller than ${comparisonAnimal}?`)
      } else {
        questions.push(t`How does this animal's size compare with the animals already on the map?`)
      }
    }
    if (feedback === 'number' || feedback === 'both') {
      questions.push(t`Does “${targetWord}” name one animal or several?`)
    }
    feedbackText = questions.join(' ')
  }

  function resetChallenge() {
    setChallengeIndex(0)
    setProposal(null)
    setFeedback('pending')
  }

  function nextChallenge() {
    setChallengeIndex(1)
    setProposal(null)
    setFeedback('pending')
    requestAnimationFrame(() => stepHeading.current?.focus())
  }

  function placeWord(position: Position) {
    setProposal(position)
    setFeedback(position.x === target.x
      ? position.y === target.y ? 'correct' : 'size'
      : position.y === target.y ? 'number' : 'both')
  }

  return (
    <section className="meaning-map" aria-labelledby={`${id}-title`}>
      <header className="meaning-map-header">
        <span className="meaning-map-eyebrow"><Trans>Start with two dimensions</Trans></span>
        <h3 id={`${id}-title`}><Trans>A simplified meaning map</Trans></h3>
        <p><Trans>Place animal words by two properties: singular or plural across the map, and the typical size of one animal from bottom to top.</Trans></p>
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
              const active = challenge ? proposal?.x === x && proposal.y === y : selected.x === x && selected.y === y
              const form = x === 0 ? t`Singular` : t`Plural`
              const size = sizeLabels[y]
              const pointLabel = showDetails
                ? challenge ? t`Place ${targetWord} at [${x}, ${y}]` : t`Select ${word}: [${x}, ${y}]`
                : challenge ? t`Place ${targetWord}: ${form}, ${size}` : t`Select ${word}`
              if (!challenge && !word) return null
              return (
                <button key={`${x}-${y}`} type="button"
                  className="meaning-map-point"
                  style={{ left: `${plotX(x)}%`, top: `${plotY(y)}%` }}
                  aria-label={challenge && word ? word : pointLabel}
                  aria-pressed={active}
                  data-active={active}
                  data-challenge={challenge}
                  data-available={challenge && !word && !solved}
                  disabled={challenge && (solved || Boolean(word))}
                  onClick={() => {
                    if (challenge) {
                      placeWord({ x, y })
                    } else {
                      setTransformed(selected.y === y && selected.x !== x)
                      setSelected({ x, y })
                    }
                  }}>
                  <span className="meaning-map-word">{word}</span>
                  <span className="meaning-map-dot" aria-hidden="true" />
                </button>
              )
            }))}
            <span className="meaning-map-column" style={{ left: '25%' }}>{showDetails && '0 · '}<Trans>Singular</Trans></span>
            <span className="meaning-map-column" style={{ left: '75%' }}>{showDetails && '1 · '}<Trans>Plural</Trans></span>
          </div>
          <p className="meaning-map-hint">{showDetails
            ? <Trans>0 and 1 are category labels, not counts of animals. Size scores are invented for this example.</Trans>
            : <Trans>Turn on “Show grid and vectors” to reveal the numbers behind each position.</Trans>}</p>
        </div>

        <aside className="meaning-map-details" aria-labelledby={`${id}-step`}>
          <h4 id={`${id}-step`} ref={stepHeading} tabIndex={-1}>{challenge ? <Trans>2. Place a new word</Trans> : <Trans>1. Explore the map</Trans>}</h4>
          {challenge ? (
            <p>{isWhale
              ? <Trans>Now place “{whale}”. Imagine a large whale. Select an empty position to see if your answer is correct.</Trans>
              : showDetails
              ? <Trans>We placed “{rabbit}” at [0, 2]. Where does “{rabbits}” belong? Select an empty position to see if your answer is correct.</Trans>
              : <Trans>Here is “{rabbit}”. Where does “{rabbits}” belong? Select an empty position to see if your answer is correct.</Trans>}</p>
          ) : <p><Trans>Select words directly on the map to compare their positions.</Trans></p>}

          <div className="meaning-map-readout" aria-live="polite" aria-atomic="true">
            <strong>{challenge ? targetWord : selectedWord}</strong>
            {vector ? showDetails ? <>
              <div className="meaning-map-vector" aria-label={t`Vector: [${vector.x}, ${vector.y}]`}>
                [<span>{vector.x}</span>, <span>{vector.y}</span>]
              </div>
              <dl>
                <div><dt><Trans>First number</Trans></dt><dd>{vector.x} · {numberLabel}</dd></div>
                <div><dt><Trans>Second number</Trans></dt><dd><Trans>Size: {vector.y}</Trans></dd></div>
              </dl>
            </> : <p>{numberLabel} · {sizeLabels[vector.y]}</p>
              : <p><Trans>Choose a position on the map.</Trans></p>}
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
                {solved && !isWhale && <button type="button" onClick={nextChallenge}><Trans>Next word</Trans></button>}
                <button type="button" className="meaning-map-secondary" onClick={resetChallenge}><Trans>Restart challenge</Trans></button>
              </div>
            )}
            <button className="meaning-map-mode" type="button" onClick={() => {
              resetChallenge()
              setChallenge(!challenge)
            }}>{challenge ? <Trans>Back to exploration</Trans> : <Trans>Try it yourself</Trans>}</button>
          </div>
        </aside>
      </div>
      <p className="meaning-map-footnote"><Trans>We chose these axes and numbers for teaching. Two properties cannot capture an animal's whole meaning: different animals could share a position. We use whole words here for clarity; a real tokenizer may split a word into several tokens.</Trans></p>
    </section>
  )
}
