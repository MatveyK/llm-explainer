import { useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './EmbeddingExamples.css'

type Point = readonly [number, number]

function Arrow({ from, to, tone = 'word' }: {
  from: Point
  to: Point
  tone?: 'word' | 'clue' | 'sum' | 'plural'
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

const start: Point = [35, 118]
const singular: Point = [127, 65]

function useComparisonWords() {
  const { t } = useLingui()
  const animal = t({ context: 'singular animal in the plural lesson', message: 'horse' })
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

export function WordDirectionRecap({ token }: { token: readonly [string, number] }) {
  const { t } = useLingui()
  const [piece, id] = token
  const word = piece.trim()
  const neighbor = t`city`
  return (
    <>
      <p><Trans>
        In the prompt, “{word}” has ID {id}. The model uses this{' '}
        <mark className="keyword-highlight keyword-highlight-red">ID</mark> to find its{' '}
        <mark className="keyword-highlight keyword-highlight-yellow">vector</mark>. On this simplified map, its arrow points
        near “{neighbor}”, a word with a related meaning.
      </Trans></p>
      <svg className="embedding-example-map" viewBox="12 47 224 85" role="img"
        aria-label={t`The arrows for “${word}” and “${neighbor}” start at the same point and end close together.`}>
        <Arrow from={start} to={singular} />
        <text x="136" y="70">{word}</text>
        <Arrow from={start} to={[140, 87]} />
        <text x="149" y="93">{neighbor}</text>
        <circle cx={start[0]} cy={start[1]} r="4" />
      </svg>
    </>
  )
}

const nextTokenStage = { start: 'word', word: 'comparison', comparison: 'start' } as const

export function TokenDirection() {
  const { t } = useLingui()
  const [stage, setStage] = useState<keyof typeof nextTokenStage>('start')
  const revealed = stage !== 'start'
  const comparing = stage === 'comparison'
  const explanationId = useId()
  const words = useComparisonWords()
  const { animal, neighbor, distant } = words
  let description = t`Example token number 42 identifies “${animal}”.`
  if (comparing) {
    description = t`All three arrows start at the same dot. “${neighbor}” ends near “${animal}”. “${distant}” points away from both.`
  } else if (revealed) {
    description = t`Token 42 leads to an arrow whose tip marks the place of “${animal}”.`
  }
  return (
    <Example title={<Trans>From numbers to a direction</Trans>}
      description={description}
      diagram={<>
        <rect x="18" y="12" width="264" height="34" rx="6" className="embedding-token-card" />
        <text x="32" y="35">{animal}</text>
        <text x="266" y="35" textAnchor="end"><Trans>Token 42</Trans></text>
        <circle cx={start[0]} cy={start[1]} r="4" />
        <text x="8" y="150" className="map-caption"><Trans>Origin</Trans></text>
        {revealed && <WordArrows words={words} comparing={comparing} />}
      </>}
      afterDiagram={
        <button type="button" aria-controls={explanationId}
          onClick={() => setStage(nextTokenStage[stage])}>
          {stage === 'start' && <Trans>Show the direction</Trans>}
          {stage === 'word' && <Trans>Show two more words</Trans>}
          {stage === 'comparison' && <Trans>Reset example</Trans>}
        </button>
      }>
      <div id={explanationId} className="map-explanations" role="status" aria-atomic="false">
        <p><Trans>An <mark className="keyword-highlight keyword-highlight-yellow">embedding</mark> represents a word in space.</Trans></p>
        {revealed && <p><Trans>
          The <mark className="keyword-highlight keyword-highlight-yellow">direction</mark> in space (the arrow) represents
          the meaning of the word “{animal}”.
        </Trans></p>}
        {comparing && <p><Trans>Words with similar meanings, like “fish” and “trout”, are close together in space.</Trans></p>}
      </div>
    </Example>
  )
}

const nextMapStage = { words: 'sum', sum: 'plural', plural: 'words' } as const
const origin: Point = [22, 174]
const horse: Point = [128, 151]
const fish: Point = [68, 104]
const sum: Point = [horse[0] + fish[0] - origin[0], horse[1] + fish[1] - origin[1]]
const pluralDistance = 54

function usePluralOffset(plural: boolean) {
  const [offset, setOffset] = useState(0)

  useEffect(() => {
    if (!plural) {
      setOffset(0)
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOffset(pluralDistance)
      return
    }

    // Give the reader a moment to see the guide before the words move.
    const startTime = performance.now() + 550
    let frame: number
    function move(now: number) {
      const progress = Math.max(0, Math.min(1, (now - startTime) / 1100))
      setOffset(pluralDistance * progress * progress * (3 - 2 * progress))
      if (progress < 1) frame = requestAnimationFrame(move)
    }
    frame = requestAnimationFrame(move)
    return () => cancelAnimationFrame(frame)
  }, [plural])

  return plural ? offset : 0
}

export function CombinedDirections() {
  const { t } = useLingui()
  const [stage, setStage] = useState<keyof typeof nextMapStage>('words')
  const explanationId = useId()
  const plural = stage === 'plural'
  const offset = usePluralOffset(plural)
  const atPlural = offset === pluralDistance
  const descriptions = {
    words: t`The horse and fish arrows start at the same dot and point toward animals. A second dashed guide points toward transport.`,
    sum: t`A copy of the fish arrow starts at the tip of horse. The combined arrow ends near seahorse.`,
    plural: t`The three arrows share a starting point. Their tips have moved equally far to the right, toward “more than one”. They now point to horses, fish and seahorses.`,
  }

  return (
    <Example title={<Trans>Can we add “horse” and “fish”?</Trans>}
      viewBox="0 0 300 252"
      description={descriptions[stage]}
      diagram={<>
        {stage === 'words' && <g className="meaning-directions-guides">
          <Arrow from={origin} to={[152, 28]} tone="clue" />
          <text x="157" y="30"><Trans>animals</Trans></text>
          <Arrow from={origin} to={[99, 235]} tone="clue" />
          <text x="106" y="241"><Trans>transport</Trans></text>
        </g>}
        {plural && <g className="plural-direction">
          <Arrow from={origin} to={[origin[0] + pluralDistance, origin[1]]} tone="plural" />
          <text x="80" y="193"><Trans>more than one</Trans></text>
          {[horse, fish, sum].map(([x, y]) => (
            <g key={y} className="plural-trail">
              <line x1={x} y1={y} x2={x + offset} y2={y} />
              <circle cx={x} cy={y} r="3.5" />
            </g>
          ))}
        </g>}
        <Arrow from={origin} to={[horse[0] + offset, horse[1]]} />
        <Arrow from={origin} to={[fish[0] + offset, fish[1]]} tone="clue" />
        <text className={atPlural ? 'plural-arrival' : undefined} x={horse[0] + offset} y={horse[1] + 19} textAnchor="middle">
          {atPlural ? <Trans>horses</Trans> : <Trans>horse</Trans>}
        </text>
        <text className={atPlural ? 'plural-arrival' : undefined} x={fish[0] + offset - 3} y={fish[1] - 9} textAnchor="end">
          {atPlural ? <Trans context="plural of fish">fish</Trans> : <Trans>fish</Trans>}
        </text>
        {stage === 'sum' && <g className="addition-copy" style={{ transform: `translate(${horse[0] - origin[0]}px, ${horse[1] - origin[1]}px)` }}>
          <Arrow from={origin} to={fish} tone="clue" />
        </g>}
        {stage !== 'words' && <>
          <g className={plural ? undefined : 'addition-sum'}>
            <Arrow from={origin} to={[sum[0] + offset, sum[1]]} tone="sum" />
          </g>
          <g className={plural ? undefined : 'addition-neighbor'}>
            <circle cx={sum[0] + 6 + offset} cy={sum[1] - 6} r="4" />
            <text className={atPlural ? 'plural-arrival' : undefined} x={sum[0] + 6 + offset} y={sum[1] - 16} textAnchor="middle">
              {atPlural ? <Trans>seahorses</Trans> : <Trans>seahorse</Trans>}
            </text>
          </g>
        </>}
        <circle cx={origin[0]} cy={origin[1]} r="4" />
      </>}
      afterDiagram={
        <button type="button" aria-controls={explanationId}
          onClick={() => setStage(nextMapStage[stage])}>
          {stage === 'words' && <Trans>Add the two vectors</Trans>}
          {stage === 'sum' && <Trans>Switch to the plural</Trans>}
          {plural && <span className="plural-caption"><Trans>Reset example</Trans></span>}
        </button>
      }>
      <div id={explanationId} className="map-explanations" role="status" aria-atomic="false">
        <p><Trans>
          The <mark className="keyword-highlight keyword-highlight-yellow">direction</mark> in space represents the meaning
          of the word.
        </Trans></p>
        {stage !== 'words' && <p><Trans>If we add the “fish” arrow to the tip of the “horse” arrow, we get “<strong>seahorse</strong>”. The model has picked up on what connects the words. A seahorse is a fish with a head shaped like a horse’s.</Trans></p>}
        {plural && <p><Trans>Adding the purple “more than one” arrow to each word gives us its plural form.</Trans></p>}
      </div>
    </Example>
  )
}
