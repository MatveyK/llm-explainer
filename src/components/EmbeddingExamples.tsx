import { useId, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './EmbeddingExamples.css'

export function NumberAxis() {
  const id = useId()
  return (
    <section className="meaning-map embedding-example" aria-labelledby={id}>
      <h3 id={id}><Trans>One axis for one property</Trans></h3>
      <p><Trans>A vector is a list of numbers. In our example, each number gives you one clue about a word. Each clue has its own axis, called a dimension. Let’s start with one clue. Does the word name one thing or several?</Trans></p>
      <div className="number-axis">
        <div><strong><Trans>cat</Trans> [0]</strong><span><Trans>Single</Trans></span></div>
        <div><strong><Trans>cats</Trans> [1]</strong><span><Trans>Multiple</Trans></span></div>
      </div>
      <p><Trans>Start with “cat” at 0. Slide to 1 and you get “cats”. It’s still the same kind of animal. All you changed is how many you’re talking about. Try the same move with “child” and you get “children”.</Trans></p>
      <p><Trans>Where would “elephant” go?</Trans></p>
    </section>
  )
}

export function VectorAddition() {
  const id = useId()
  const { t } = useLingui()
  const [added, setAdded] = useState(false)
  return (
    <section className="meaning-map embedding-example" aria-labelledby={id}>
      <h3 id={id}><Trans>What happens when we add two word vectors?</Trans></h3>
      <p><Trans>Imagine a map with two scores for each word. Move right for a stronger link to water and up for a stronger link to birds. We chose these scores for this example.</Trans></p>
      <div className="addition-layout">
        <svg viewBox="0 0 380 266" role="img" aria-label={added
          ? t`The sum lands at [3, 3], one step to the right of duck at [2, 3].`
          : t`Water points three steps right. Bird points three steps up. Duck sits at [2, 3].`}>
          <defs>
            {['water', 'bird', 'sum'].map(word => (
              <marker key={word} id={`${id}-${word}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto">
                <path className={`addition-${word}`} d="M0 0 L10 5 L0 10 Z" />
              </marker>
            ))}
          </defs>
          <g aria-hidden="true">
            <text x="12" y="18"><Trans>Link to birds ↑</Trans></text>
            <text x="340" y="258" textAnchor="end"><Trans>Link to water →</Trans></text>
            {[0, 1, 2, 3].map(n => (
              <g key={n}>
                <line className="vector-explanation-grid" x1={50 + 82 * n} x2={50 + 82 * n} y1="45" y2="201" />
                <line className="vector-explanation-grid" x1="50" x2="310" y1={201 - 52 * n} y2={201 - 52 * n} />
              </g>
            ))}
            <line className="addition-water" x1="50" y1="201" x2="296" y2="201" markerEnd={`url(#${id}-water)`} />
            <line className="addition-bird" x1="50" y1="201" x2="50" y2="45" markerEnd={`url(#${id}-bird)`} />
            {added && <>
              <line className="addition-bird" x1="296" y1="201" x2="296" y2="45" markerEnd={`url(#${id}-bird)`} />
              <line className="addition-sum" x1="50" y1="201" x2="296" y2="45" markerEnd={`url(#${id}-sum)`} />
              <text x="296" y="33" textAnchor="middle">[3, 3]</text>
            </>}
            <circle cx="214" cy="45" r="5" fill="#343b40" />
            <text x="208" y="70" textAnchor="end"><Trans>duck</Trans> [2, 3]</text>
            <text x="60" y="38"><Trans>bird</Trans> [0, 3]</text>
            <text x="296" y="225" textAnchor="middle"><Trans>water</Trans> [3, 0]</text>
            <text x="50" y="225" textAnchor="middle">[0, 0]</text>
          </g>
        </svg>
        <div className="meaning-map-details">
          <p><Trans>Start at the tip of “water” [3, 0]. Add “bird” [0, 3] by moving three steps up from there. Which word will be closest?</Trans></p>
          <button type="button" aria-expanded={added} aria-controls={`${id}-result`} onClick={() => setAdded(!added)}>
            {added ? <Trans>Reset example</Trans> : <Trans>Add vectors</Trans>}
          </button>
          <div id={`${id}-result`} hidden={!added}>
            <p className="addition-equation">[3 + 0, 0 + 3] = [3, 3]</p>
            <p><Trans>Add the first coordinates together, then the second coordinates. The sum gives us a position. Of the words on this map, “duck” is closest. A duck is a bird that spends time in water, so the word fits both clues.</Trans></p>
          </div>
        </div>
      </div>
    </section>
  )
}
