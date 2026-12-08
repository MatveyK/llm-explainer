import { useId } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './VectorExplanation.css'

export function VectorExplanation() {
  const { t } = useLingui()
  const id = useId()

  return (
    <details className="vector-explanation">
      <summary><Trans>What is a vector?</Trans></summary>
      <div className="vector-explanation-intro">
        <p>
          <Trans>
            A <mark className="keyword-highlight keyword-highlight-yellow">vector</mark> is an ordered list of numbers. In
            two <mark className="keyword-highlight keyword-highlight-yellow">dimensions</mark>, we can draw it as an arrow:
            each number tells us how far to move along one axis.
          </Trans>
        </p>
      </div>

      <div className="vector-explanation-layout">
        <div className="vector-explanation-steps">
          <div className="vector-explanation-numbers" aria-label={t`Example vector: [3, 2]`}>
            [<span className="vector-explanation-x">3</span>, <span className="vector-explanation-y">2</span>]
          </div>
          <p><Trans>Start at the origin: [0, 0]. Read the numbers in order.</Trans></p>
          <ol>
            <li><strong className="vector-explanation-x"><Trans>3 steps right</Trans></strong><br /><Trans>The first number gives the horizontal movement.</Trans></li>
            <li><strong className="vector-explanation-y"><Trans>2 steps up</Trans></strong><br /><Trans>The second number gives the vertical movement.</Trans></li>
          </ol>
          <p><Trans>The diagonal arrow combines both movements. Its tip is at the position [3, 2].</Trans></p>
        </div>

        <svg className="vector-explanation-plot" viewBox="0 0 360 340" role="img"
          aria-labelledby={`${id}-diagram-title ${id}-diagram-desc`}>
          <title id={`${id}-diagram-title`}><Trans>The vector [3, 2], drawn as an arrow</Trans></title>
          <desc id={`${id}-diagram-desc`}><Trans>From the origin [0, 0], move three units right and two units up. A diagonal arrow connects the origin to the endpoint [3, 2].</Trans></desc>
          <defs>
            {['x', 'y', 'result'].map((direction) => (
              <marker key={direction} id={`${id}-${direction}`} viewBox="0 0 10 10"
                refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M 0 0 L 10 5 L 0 10 z" className={`vector-explanation-fill-${direction}`} />
              </marker>
            ))}
          </defs>
          <g aria-hidden="true">
            {[0, 1, 2, 3, 4].map((n) => (
              <g key={n}>
                <line className="vector-explanation-grid" x1={60 + n * 60} x2={60 + n * 60} y1="60" y2="260" />
                <text className="vector-explanation-tick" x={60 + n * 60} y="281" textAnchor="middle">{n}</text>
              </g>
            ))}
            {[1, 2, 3].map((n) => (
              <g key={n}>
                <line className="vector-explanation-grid" x1="60" x2="300" y1={260 - n * 60} y2={260 - n * 60} />
                <text className="vector-explanation-tick" x="45" y={265 - n * 60} textAnchor="end">{n}</text>
              </g>
            ))}
            <path className="vector-explanation-axes" d="M 60 44 V 260 H 321" />
            <text className="vector-explanation-tick" x="328" y="265">x</text>
            <text className="vector-explanation-tick" x="55" y="33">y</text>
            <line className="vector-explanation-move-x" x1="60" y1="260" x2="240" y2="260" markerEnd={`url(#${id}-x)`} />
            <line className="vector-explanation-move-y" x1="240" y1="260" x2="240" y2="140" markerEnd={`url(#${id}-y)`} />
            <line className="vector-explanation-result" x1="60" y1="260" x2="240" y2="140" markerEnd={`url(#${id}-result)`} />
            <circle cx="60" cy="260" r="4" fill="#1f2428" />
            <circle cx="240" cy="140" r="4" fill="#1f2428" />
            <text className="vector-explanation-endpoint" x="244" y="119">[3, 2]</text>
            <text className="vector-explanation-label vector-explanation-x" x="150" y="310" textAnchor="middle"><Trans>3 right</Trans></text>
            <text className="vector-explanation-label vector-explanation-y" x="254" y="205"><Trans>2 up</Trans></text>
          </g>
        </svg>
      </div>

      <p className="vector-explanation-takeaway">
        <Trans>Two numbers were enough to draw this arrow. The model uses many more numbers for each token. A clue like “more than one” can be spread across many of them.</Trans>
      </p>
    </details>
  )
}
