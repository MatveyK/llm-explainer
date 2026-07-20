import { useState } from 'react'
import type { CSSProperties } from 'react'
import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { DemoPanel } from '../components/DemoPanel'
import EmbeddingExplorer from '../components/EmbeddingExplorer'

const concepts = [
  { label: 'king', x: 72, y: 24 },
  { label: 'queen', x: 78, y: 38 },
  { label: 'river', x: 20, y: 72 },
  { label: 'stream', x: 30, y: 68 },
  { label: 'code', x: 50, y: 34 },
]

export function EmbeddingsChapter() {
  const [context, setContext] = useState(48)

  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 2</Trans>}
      id="embeddings"
      title={<Trans>Word Embeddings</Trans>}
    >
      <p>
        <Trans>
          After tokenization, every token becomes a{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            vector
          </mark>
          . You can picture that vector as a{' '}
          <mark className="keyword-highlight keyword-highlight-yellow">
            position
          </mark>{' '}
          in a very large meaning space, where nearby positions tend to behave
          similarly.
        </Trans>
      </p>
      <p>
        <Trans>
          The model never stores a dictionary definition for each point.
          Instead, it learns useful{' '}
          <mark className="keyword-highlight keyword-highlight-blue">
            coordinates
          </mark>{' '}
          from the{' '}
          <mark className="keyword-highlight keyword-highlight-red">
            statistical company
          </mark>{' '}
          each token keeps across training examples.
        </Trans>
      </p>

      <DemoPanel
        title={<Trans>Semantic map</Trans>}
        caption={
          <Trans>
            The highlighted band stands in for context: it changes which
            neighboring meanings are most useful right now.
          </Trans>
        }
      >
        <div className="embedding-demo">
          <div
            className="context-band"
            style={{ '--context-x': `${context}%` } as CSSProperties}
          />
          {concepts.map((concept) => (
            <span
              className="concept-dot"
              key={concept.label}
              style={
                {
                  '--dot-x': `${concept.x}%`,
                  '--dot-y': `${concept.y}%`,
                } as CSSProperties
              }
            >
              {concept.label}
            </span>
          ))}
          <label className="demo-control floating-control">
            <span>
              <Trans>Context</Trans>
            </span>
            <input
              max="86"
              min="14"
              onChange={(event) => setContext(Number(event.currentTarget.value))}
              type="range"
              value={context}
            />
          </label>
        </div>
      </DemoPanel>
      <EmbeddingExplorer />
    </ChapterFrame>
  )
}
