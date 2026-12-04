import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './EmbeddingExamples.css'

type Point = readonly [number, number]

function Arrow({ from, to, tone = 'word' }: {
  from: Point
  to: Point
  tone?: 'word' | 'clue' | 'sum'
}) {
  const marker = useId()
  return (
    <g className={`lesson-arrow lesson-arrow-${tone}`}>
      <defs>
        <marker id={marker} viewBox="0 0 10 10" refX="10" refY="5"
          markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0 0 L10 5 L0 10 L3 5 Z" fill="currentColor" />
        </marker>
      </defs>
      <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]}
        stroke="currentColor" strokeWidth="3" markerEnd={`url(#${marker})`} />
    </g>
  )
}

function Example({ title, children, diagram, description, afterDiagram, viewBox = '0 0 300 160' }: {
  title: ReactNode
  children: ReactNode
  diagram: ReactNode
  description: string
  afterDiagram?: ReactNode
  viewBox?: string
}) {
  const id = useId()
  return (
    <section className="embedding-example" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      <div className="embedding-example-body">
        <div>{children}</div>
        <svg className="embedding-example-map" viewBox={viewBox} role="img" aria-label={description}>
          {diagram}
        </svg>
      </div>
      {afterDiagram}
    </section>
  )
}

// Reuse the same starting point and word position for the lookup and plural move.
const start: Point = [35, 118]
const singular: Point = [127, 65]
const plural: Point = [249, 65]

function useExampleAnimal() {
  const { t } = useLingui()
  return t({ context: 'singular animal in the plural lesson', message: 'horse' })
}

function useComparisonWords() {
  const { t } = useLingui()
  const animal = useExampleAnimal()
  const neighbor = t({ context: 'nearby word in the embedding comparison', message: 'pony' })
  const distant = t`bicycle`
  return { animal, neighbor, distant }
}

function WordArrows({ words, comparing }: { words: ReturnType<typeof useComparisonWords>; comparing: boolean }) {
  return (
    <g className="token-direction-reveal">
      <Arrow from={start} to={singular} />
      <text x="136" y="71">{words.animal}</text>
      {comparing && <>
        <Arrow from={start} to={[140, 87]} />
        <text x="149" y="93">{words.neighbor}</text>
        <g className="token-direction-down">
          <Arrow from={start} to={[83, 147]} />
          <text x="92" y="152">{words.distant}</text>
        </g>
      </>}
    </g>
  )
}

const nextTokenStage = { start: 'word', word: 'comparison', comparison: 'start' } as const

export function TokenDirection() {
  const { t } = useLingui()
  const [stage, setStage] = useState<keyof typeof nextTokenStage>('start')
  const revealed = stage !== 'start'
  const comparing = stage === 'comparison'
  const explanationId = useId()
  const comparisonId = useId()
  const words = useComparisonWords()
  const { animal, neighbor, distant } = words
  let description = t`Example token number 42 identifies “${animal}”.`
  if (comparing) {
    description = t`All three arrows start at the same dot. “${neighbor}” ends near “${animal}”. “${distant}” points away from both.`
  } else if (revealed) {
    description = t`Token 42 leads to an arrow whose tip marks the place of “${animal}”.`
  }
  return (
    <Example title={<Trans>From a token number to an arrow</Trans>}
      description={description}
      diagram={<>
        <rect x="18" y="12" width="264" height="34" rx="6" className="embedding-token-card" />
        <text x="32" y="35">{animal}</text>
        <text x="266" y="35" textAnchor="end"><Trans>Token 42</Trans></text>
        <circle cx={start[0]} cy={start[1]} r="4" />
        <text x="19" y="143" className="map-caption"><Trans>Start</Trans></text>
        {revealed && <WordArrows words={words} comparing={comparing} />}
      </>}
      afterDiagram={<>
        <div id={explanationId} role="status" className="token-direction-details" data-open={revealed}>
          <div inert={!revealed}>
            <p><Trans>This arrow represents the <mark className="keyword-highlight keyword-highlight-blue">embedding</mark> of the token “{animal}”. This embedding represents the “<mark className="keyword-highlight keyword-highlight-red">meaning</mark>” of the word.</Trans></p>
          </div>
        </div>
        <div id={comparisonId} role="status" className="token-direction-details" data-open={comparing}>
          <div inert={!comparing}>
            <p><Trans>During training, words used in similar ways tend to end up near each other.</Trans></p>
          </div>
        </div>
        <button type="button" aria-controls={`${explanationId} ${comparisonId}`}
          onClick={() => setStage(nextTokenStage[stage])}>
          {stage === 'start' && <Trans>Show the arrow</Trans>}
          {stage === 'word' && <Trans>Show two more words</Trans>}
          {stage === 'comparison' && <Trans>Reset example</Trans>}
        </button>
      </>}>
      <p><Trans>Each token has its own arrow (a <mark className="keyword-highlight keyword-highlight-blue">vector</mark>) that points in a particular direction.</Trans></p>
    </Example>
  )
}

export function MeaningDirections() {
  const { t } = useLingui()
  const [placed, setPlaced] = useState(false)
  const explanationId = useId()
  const words = useComparisonWords()
  const { animal, neighbor, distant } = words
  return (
    <Example title={<Trans>What can a direction tell us?</Trans>} viewBox="0 0 300 218"
      description={placed
        ? t`Three solid arrows start at the same dot as the two dashed directions. “${animal}” and “${neighbor}” point mostly toward animals. “${distant}” points mostly toward transport.`
        : t`Two dashed arrows start at the same dot. One points toward animals, the other toward transport.`}
      diagram={<>
        <g className="meaning-directions-guides">
          <Arrow from={start} to={[179, 18]} tone="clue" />
          <text x="186" y="24"><Trans>animals</Trans></text>
          <Arrow from={start} to={[131, 198]} tone="clue" />
          <text x="139" y="203"><Trans>transport</Trans></text>
        </g>
        {placed && <WordArrows words={words} comparing />}
        <circle cx={start[0]} cy={start[1]} r="4" />
      </>}
      afterDiagram={<>
        <div id={explanationId} role="status" className="token-direction-details" data-open={placed}>
          <div inert={!placed}>
            <p><Trans>The arrows for “{animal}” and “{neighbor}” point mostly toward animals. The arrow for “{distant}” points mostly toward transport. These two directions represent two <mark className="keyword-highlight keyword-highlight-yellow">dimensions</mark> of meaning. Each word’s arrow is its <mark className="keyword-highlight keyword-highlight-blue">vector</mark>. The way it points shows how strongly the word is linked to each dimension.</Trans></p>
          </div>
        </div>
        <button type="button" aria-expanded={placed} aria-controls={explanationId} onClick={() => setPlaced(!placed)}>
          {placed ? <Trans>Reset example</Trans> : <Trans>Place the word arrows</Trans>}
        </button>
      </>}>
      <p><Trans>On this map, each <mark className="keyword-highlight keyword-highlight-yellow">direction</mark> gives you a clue about meaning.</Trans></p>
    </Example>
  )
}

export function PluralDirection() {
  const { t } = useLingui()
  const [moved, setMoved] = useState(false)
  const explanationId = useId()
  const animal = useExampleAnimal()
  const animals = t({ context: 'plural animal in the plural lesson', message: 'horses' })
  return (
    <Example title={<Trans>A change in direction is a change in meaning</Trans>}
      description={moved
        ? t`The dashed arrow points right toward “more than one”. Following that direction from “${animal}” leads to “${animals}”.`
        : t`The word arrow points to “${animal}”. The dashed arrow points right toward “more than one”.`}
      diagram={<>
        <g className="meaning-directions-guides">
          <Arrow from={start} to={[plural[0], start[1]]} tone="clue" />
          <text x={(start[0] + plural[0]) / 2} y="144" textAnchor="middle"><Trans>more than one</Trans></text>
        </g>
        <Arrow from={start} to={singular} />
        <circle cx={start[0]} cy={start[1]} r="4" />
        <text x={singular[0]} y="52" textAnchor="middle">{animal}</text>
        {moved && <g className="embedding-reveal">
          <Arrow from={singular} to={plural} tone="clue" />
          <text x={plural[0]} y="52" textAnchor="middle">{animals}</text>
        </g>}
      </>}
      afterDiagram={<>
        <div id={explanationId} role="status" className="token-direction-details" data-open={moved}>
          <div inert={!moved}>
            <p><Trans>We reach the word “<strong>{animals}</strong>”. On this map, changing the <mark className="keyword-highlight keyword-highlight-yellow">direction</mark> of the arrow changes the <mark className="keyword-highlight keyword-highlight-red">meaning</mark> of the word. We’re still talking about the same kind of animal, but we’ve gone from one {animal} to several.</Trans></p>
          </div>
        </div>
        <button type="button" aria-expanded={moved} aria-controls={explanationId} onClick={() => setMoved(!moved)}>
          {moved ? <Trans>Back to one animal</Trans> : <Trans>Follow the direction</Trans>}
        </button>
      </>}>
      <p><Trans>If we start at the word “{animal}” and follow the direction “more than one”, which word will we reach?</Trans></p>
    </Example>
  )
}

export function CombinedDirections() {
  const { t } = useLingui()
  const [combined, setCombined] = useState(false)
  const explanationId = useId()
  const origin: Point = [40, 130]
  const horse: Point = [178, 117]
  const fish: Point = [92, 59]
  const sum: Point = [horse[0] + fish[0] - origin[0], horse[1] + fish[1] - origin[1]]
  return (
    <Example title={<Trans>Where do “horse” and “fish” take us?</Trans>}
      description={combined ? t`A copy of the fish arrow starts at the tip of horse. The combined arrow ends near seahorse.` : t`The horse and fish arrows leave the same starting point and point to different words.`}
      diagram={<>
        <Arrow from={origin} to={horse} />
        <Arrow from={origin} to={fish} tone="clue" />
        <text x="178" y="143" textAnchor="middle"><Trans>horse</Trans></text>
        <text x="88" y="48" textAnchor="end"><Trans>fish</Trans></text>
        {combined && <>
          <g className="addition-copy" style={{ transform: `translate(${horse[0] - origin[0]}px, ${horse[1] - origin[1]}px)` }}>
            <Arrow from={origin} to={fish} tone="clue" />
          </g>
          <g className="addition-sum">
            <Arrow from={origin} to={sum} tone="sum" />
          </g>
          <g className="addition-neighbor">
            <circle cx="242" cy="36" r="4" />
            <text x="276" y="24" textAnchor="end"><Trans>seahorse</Trans></text>
          </g>
        </>}
        <circle cx={origin[0]} cy={origin[1]} r="4" />
      </>}
      afterDiagram={<>
        <div id={explanationId} role="status" className="token-direction-details addition-explanation" data-open={combined}>
          <div inert={!combined}>
            <p><Trans>Each vector carries clues about its word’s meaning. The green arrow is their sum. On our map, it points near <strong>seahorse</strong>, a fish with a head shaped like a horse’s. The result brings together an idea from each word.</Trans></p>
            <p><Trans>By adding their vectors, we can do math with words.</Trans></p>
          </div>
        </div>
        <button type="button" aria-expanded={combined} aria-controls={explanationId} onClick={() => setCombined(!combined)}>
          {combined ? <Trans>Reset example</Trans> : <Trans>Add the two vectors</Trans>}
        </button>
      </>}>
      <p><Trans>Each token is a <mark className="keyword-highlight keyword-highlight-blue">vector</mark>. This means we can do math with them. In particular, we can add them together.</Trans></p>
      <p><Trans>Each vector carries meaning, so adding two vectors gives us a new meaning that combines the two.</Trans></p>
    </Example>
  )
}
