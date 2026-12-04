import { useMemo, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { PCA } from 'ml-pca'
import { embeddingResource, EMBEDDING_MODEL_ID as MODEL_ID } from '../lib/embeddingModel'
import type { TensorLike } from '../lib/embeddingModel'
import { ModelLoadingStatus } from './ModelLoadingStatus'

type WordPoint = {
  color: string
  group: number
  label: string
  vector: number[]
  x: number
  y: number
}

type Neighbor = WordPoint & {
  similarity: number
}

type ExplorerStatus = 'idle' | 'loading-model' | 'projecting' | 'complete' | 'failed'

type ExplorerError = 'too-few' | 'model-failed' | ''

const MAX_WORDS = 30
const PLOT_PADDING = 10

const dynamicColors = ['#16a36a', '#7856e8', '#e59a16', '#168dad']

function parseWords(input: string) {
  const seen = new Set<string>()

  return input
    .split(/[,\n]+/)
    .map((word) => word.trim())
    .filter(Boolean)
    .filter((word) => {
      const key = word.normalize('NFKC').toLocaleLowerCase()

      if (seen.has(key)) {
        return false
      }

      seen.add(key)
      return true
    })
    .slice(0, MAX_WORDS)
}

function coerceVectors(output: TensorLike) {
  const values = output.tolist()

  if (!Array.isArray(values)) {
    throw new Error('Unexpected embedding output.')
  }

  if (values.every((item) => typeof item === 'number')) {
    return [values as number[]]
  }

  if (values.every((item) => Array.isArray(item))) {
    return values as number[][]
  }

  throw new Error('Unexpected embedding output shape.')
}

function cosineSimilarity(a: number[], b: number[]) {
  const dotProduct = a.reduce(
    (total, value, index) => total + value * (b[index] ?? 0),
    0,
  )
  const magnitude = (vector: number[]) =>
    Math.sqrt(vector.reduce((total, value) => total + value ** 2, 0))

  const denominator = magnitude(a) * magnitude(b)

  return denominator === 0 ? 0 : dotProduct / denominator
}

function findNeighbors(selected: WordPoint, points: WordPoint[], count = 2) {
  return points
    .filter((candidate) => candidate.label !== selected.label)
    .map((candidate) => ({
      ...candidate,
      similarity: cosineSimilarity(selected.vector, candidate.vector),
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, count)
}

function createSimilarityGroups(vectors: number[][]) {
  const parent = vectors.map((_, index) => index)

  function find(index: number): number {
    if (parent[index] !== index) {
      parent[index] = find(parent[index])
    }

    return parent[index]
  }

  function union(a: number, b: number) {
    const rootA = find(a)
    const rootB = find(b)

    if (rootA !== rootB) {
      parent[rootB] = rootA
    }
  }

  vectors.forEach((vector, index) => {
    let closestIndex = index
    let closestSimilarity = -Infinity

    vectors.forEach((candidate, candidateIndex) => {
      if (candidateIndex === index) {
        return
      }

      const similarity = cosineSimilarity(vector, candidate)

      if (similarity > closestSimilarity) {
        closestSimilarity = similarity
        closestIndex = candidateIndex
      }
    })

    if (closestIndex !== index) {
      union(index, closestIndex)
    }
  })

  const groupIndexes = new Map<number, number>()

  return vectors.map((_, index) => {
    const root = find(index)
    const groupIndex = groupIndexes.get(root) ?? groupIndexes.size

    groupIndexes.set(root, groupIndex)
    return groupIndex
  })
}

function normalizeRange(value: number, min: number, max: number) {
  if (max === min) {
    return 50
  }

  return (
    PLOT_PADDING +
    ((value - min) / (max - min)) * (100 - PLOT_PADDING * 2)
  )
}

function projectVectors(labels: string[], vectors: number[][]) {
  const groups = createSimilarityGroups(vectors)
  const coordinates =
    vectors.length === 2
      ? [
          [22, 50],
          [78, 50],
        ]
      : (new PCA(vectors, { center: true, scale: false })
          .predict(vectors, { nComponents: 2 })
          .to2DArray() as number[][])

  const xs = coordinates.map(([x]) => x)
  const ys = coordinates.map(([, y]) => y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)

  return labels.map((label, index) => ({
    label,
    vector: vectors[index],
    group: groups[index],
    x:
      vectors.length === 2
        ? coordinates[index][0]
        : normalizeRange(coordinates[index][0], minX, maxX),
    y:
      vectors.length === 2
        ? coordinates[index][1]
        : 100 - normalizeRange(coordinates[index][1], minY, maxY),
    color: dynamicColors[groups[index] % dynamicColors.length],
  }))
}

export default function EmbeddingExplorer() {
  const { t } = useLingui()
  const [editedInput, setEditedInput] = useState<string | null>(null)
  const input = editedInput ?? t`fish, whale, shark, primate, gorilla, macaque, tuna, mackerel, sardine`
  const [points, setPoints] = useState<WordPoint[]>([])
  const [selectedLabel, setSelectedLabel] = useState('')
  const [status, setStatus] = useState<ExplorerStatus>('idle')
  const [error, setError] = useState<ExplorerError>('')
  const [projectedCount, setProjectedCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)

  const selected = points.find((point) => point.label === selectedLabel)
  const neighbors = useMemo(
    () => (selected ? findNeighbors(selected, points) : []),
    [points, selected],
  )
  const selectedGroupPoints = selected
    ? points.filter(
        (point) => point.group === selected.group && point.label !== selected.label,
      )
    : []
  const vectorPreview = selected?.vector.slice(0, 8) ?? []
  const statusMessage =
    status === 'loading-model'
      ? t`Loading the embedding model...`
      : status === 'projecting'
        ? t`Embedding words and projecting them...`
        : status === 'complete'
          ? t`Projected ${projectedCount} entries with ${MODEL_ID}.`
          : status === 'failed'
            ? t`The previous map is still shown.`
            : t`Enter at least two words or short phrases to project them on the map.`
  const errorMessage =
    error === 'too-few'
      ? t`Enter at least two unique words or phrases to draw the map.`
      : error === 'model-failed'
        ? t`The embedding model could not be loaded.`
        : ''

  async function embedWords() {
    const labels = parseWords(input)

    setError('')

    if (labels.length < 2) {
      setError('too-few')
      return
    }

    setEditedInput(input)
    setIsLoading(true)
    setStatus(embeddingResource.getStatus() === 'ready' ? 'projecting' : 'loading-model')

    try {
      const extractor = await embeddingResource.load()

      setStatus('projecting')

      const output = (await extractor(labels, {
        pooling: 'mean',
        normalize: true,
      })) as TensorLike
      const vectors = coerceVectors(output)
      const projectedPoints = projectVectors(labels, vectors)

      setPoints(projectedPoints)
      setSelectedLabel(projectedPoints[0].label)
      setProjectedCount(projectedPoints.length)
      setStatus('complete')
    } catch {
      setError('model-failed')
      setStatus('failed')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <section className="embedding-explorer" aria-labelledby="embedding-explorer-title">
      <div className="embedding-explorer-header">
        <div>
          <h3 id="embedding-explorer-title">
            <Trans>Explore embeddings</Trans>
          </h3>
          <p>{statusMessage}</p>
        </div>
        <button disabled={isLoading} onClick={embedWords} type="button">
          {isLoading ? <Trans>Drawing…</Trans> : <Trans>Draw the map</Trans>}
        </button>
      </div>

      {!isLoading && status !== 'failed' ? <ModelLoadingStatus resource={embeddingResource} /> : null}

      <label className="embedding-input">
        <span>
          <Trans>Words or short phrases</Trans>
        </span>
        <textarea
          disabled={isLoading}
          aria-label={t`Words or short phrases`}
          onChange={(event) => setEditedInput(event.currentTarget.value)}
          placeholder={t`fish, shark, gorilla`}
          rows={3}
          value={input}
        />
      </label>

      {errorMessage ? <p className="embedding-error">{errorMessage}</p> : null}

      <div className="embedding-layout">
        <div className="embedding-plot">
          <svg
            aria-label={t`Two-dimensional projection of word embeddings`}
            role="img"
            viewBox="0 0 100 100"
          >
            {selected
              ? selectedGroupPoints.map((groupPoint) => (
              <line
                className="embedding-connection"
                key={`${selected.label}-${groupPoint.label}`}
                opacity="0.65"
                stroke={selected.color}
                strokeDasharray="1.5 1.5"
                strokeWidth="0.55"
                x1={selected.x}
                x2={groupPoint.x}
                y1={selected.y}
                y2={groupPoint.y}
              />
                ))
              : null}

            {points.map((point) => {
              const isSelected = point.label === selected?.label
              const isSelectedGroupMember =
                selected !== undefined && point.group === selected.group

              return (
                <g
                  aria-label={t`Select ${point.label}`}
                  className="embedding-word"
                  key={point.label}
                  onClick={() => setSelectedLabel(point.label)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSelectedLabel(point.label)
                    }
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <circle
                    cx={point.x}
                    cy={point.y}
                    fill={point.color}
                    opacity={isSelectedGroupMember ? 1 : 0.42}
                    r={isSelected ? 3.3 : isSelectedGroupMember ? 2.5 : 1.9}
                    stroke={isSelected ? 'white' : 'none'}
                    strokeWidth={isSelected ? 0.8 : 0}
                  />
                  <text
                    fill={isSelectedGroupMember ? '#202331' : '#858a9d'}
                    fontSize="3.2"
                    fontWeight={isSelected ? 750 : 500}
                    textAnchor="middle"
                    x={point.x}
                    y={Math.max(5, point.y - 4.5)}
                  >
                    {point.label}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>

        <aside className="embedding-sidebar">
          <div className="embedding-label">
            <Trans>Selected word</Trans>
          </div>
          <div className="embedding-selected-word">
            {selected ? selected.label : <Trans>None</Trans>}
          </div>

          <div className="embedding-label">
            <Trans>Vector preview</Trans>
          </div>
          <div className="embedding-vector">
            {vectorPreview.map((value, index) => (
              <span key={`${selected?.label ?? 'empty'}-${index}`}>
                {value.toFixed(2)}
              </span>
            ))}
          </div>

          <div className="embedding-label">
            <Trans>Nearest words</Trans>
          </div>
          <div>
            {neighbors.map((neighbor) => (
              <div className="embedding-neighbor" key={neighbor.label}>
                <span>{neighbor.label}</span>
                <span className="embedding-score">
                  {neighbor.similarity.toFixed(3)}
                </span>
              </div>
            ))}
          </div>

          <p className="embedding-note">
            <Trans>
              This model uses hundreds of <mark className="keyword-highlight keyword-highlight-yellow">dimensions</mark>.
              The map brings them down to two so we can see which words are close together.
            </Trans>
          </p>
        </aside>
      </div>
    </section>
  )
}
