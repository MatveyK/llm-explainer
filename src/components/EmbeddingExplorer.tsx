import { useMemo, useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { PCA } from 'ml-pca'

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

type TensorLike = {
  tolist: () => unknown
}

type FeatureExtractor = (
  texts: string | string[],
  options?: { normalize?: boolean; pooling?: 'mean' },
) => Promise<TensorLike>

type ProjectionMode = 'pca' | 'raw'

type ExplorerStatus = 'idle' | 'loading-model' | 'projecting' | 'complete' | 'failed'

type ExplorerError = 'too-few' | 'model-failed' | ''

const MODEL_ID = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2'
const MAX_WORDS = 30
const PLOT_PADDING = 10

const dynamicColors = ['#16a36a', '#7856e8', '#e59a16', '#168dad']

let extractorPromise: Promise<FeatureExtractor> | null = null

function getExtractor() {
  extractorPromise ??= import('@huggingface/transformers').then(
    ({ pipeline }) =>
      pipeline('feature-extraction', MODEL_ID) as Promise<FeatureExtractor>,
  )

  return extractorPromise
}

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

function projectVectors(
  labels: string[],
  vectors: number[][],
  mode: ProjectionMode,
  rawXDimension: number,
  rawYDimension: number,
) {
  const groups = createSimilarityGroups(vectors)
  const coordinates =
    mode === 'raw'
      ? vectors.map((vector) => [
          vector[rawXDimension] ?? 0,
          vector[rawYDimension] ?? 0,
        ])
      : vectors.length === 2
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
      mode === 'pca' && vectors.length === 2
        ? coordinates[index][0]
        : normalizeRange(coordinates[index][0], minX, maxX),
    y:
      mode === 'pca' && vectors.length === 2
        ? coordinates[index][1]
        : 100 - normalizeRange(coordinates[index][1], minY, maxY),
    color: dynamicColors[groups[index] % dynamicColors.length],
  }))
}

export default function EmbeddingExplorer() {
  const { t } = useLingui()
  const [input, setInput] = useState('')
  const [embeddedLabels, setEmbeddedLabels] = useState<string[]>([])
  const [embeddedVectors, setEmbeddedVectors] = useState<number[][]>([])
  const [selectedLabel, setSelectedLabel] = useState('')
  const [projectionMode, setProjectionMode] = useState<ProjectionMode>('pca')
  const [rawXDimension, setRawXDimension] = useState(0)
  const [rawYDimension, setRawYDimension] = useState(1)
  const [status, setStatus] = useState<ExplorerStatus>('idle')
  const [error, setError] = useState<ExplorerError>('')
  const [projectedCount, setProjectedCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)

  const maxDimension = (embeddedVectors[0]?.length ?? 1) - 1
  const hasEmbeddings = embeddedVectors.length > 0
  const points = useMemo(
    () =>
      embeddedVectors.length > 0
        ? projectVectors(
            embeddedLabels,
            embeddedVectors,
            projectionMode,
            Math.min(rawXDimension, maxDimension),
            Math.min(rawYDimension, maxDimension),
          )
        : [],
    [
      embeddedLabels,
      embeddedVectors,
      maxDimension,
      projectionMode,
      rawXDimension,
      rawYDimension,
    ],
  )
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

  function updateRawDimension(
    value: string,
    setter: (dimension: number) => void,
  ) {
    const nextValue = Number(value)

    if (!Number.isFinite(nextValue)) {
      return
    }

    setter(Math.max(0, Math.min(Math.trunc(nextValue), maxDimension)))
  }

  async function embedWords() {
    const labels = parseWords(input)

    setError('')

    if (labels.length < 2) {
      setError('too-few')
      return
    }

    setIsLoading(true)
    setStatus('loading-model')

    try {
      const extractor = await getExtractor()

      setStatus('projecting')

      const output = (await extractor(labels, {
        pooling: 'mean',
        normalize: true,
      })) as TensorLike
      const vectors = coerceVectors(output)

      setEmbeddedLabels(labels)
      setEmbeddedVectors(vectors)
      setRawXDimension(0)
      setRawYDimension(Math.min(1, vectors[0].length - 1))
      setSelectedLabel(labels[0])
      setProjectedCount(labels.length)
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
          {isLoading ? <Trans>Embedding...</Trans> : <Trans>Embed</Trans>}
        </button>
      </div>

      <label className="embedding-input">
        <span>
          <Trans>Words or short phrases</Trans>
        </span>
        <textarea
          disabled={isLoading}
          aria-label={t`Words or short phrases`}
          onChange={(event) => setInput(event.currentTarget.value)}
          placeholder={t`chat, chien, pizza, reine`}
          rows={3}
          value={input}
        />
      </label>

      <div className="embedding-projection-controls">
        <fieldset>
          <legend>
            <Trans>Projection</Trans>
          </legend>
          <label>
            <input
              checked={projectionMode === 'pca'}
              name="embedding-projection-mode"
              onChange={() => setProjectionMode('pca')}
              type="radio"
            />
            <span>
              <Trans>PCA</Trans>
            </span>
          </label>
          <label>
            <input
              checked={projectionMode === 'raw'}
              name="embedding-projection-mode"
              onChange={() => setProjectionMode('raw')}
              type="radio"
            />
            <span>
              <Trans>Raw dimensions</Trans>
            </span>
          </label>
        </fieldset>

        <div className="embedding-dimension-controls">
          <label>
            <span>
              <Trans>X dimension</Trans>
            </span>
            <input
              disabled={!hasEmbeddings || projectionMode !== 'raw'}
              max={Math.max(0, maxDimension)}
              min="0"
              onChange={(event) =>
                updateRawDimension(event.currentTarget.value, setRawXDimension)
              }
              type="number"
              value={Math.min(rawXDimension, Math.max(0, maxDimension))}
            />
          </label>
          <label>
            <span>
              <Trans>Y dimension</Trans>
            </span>
            <input
              disabled={!hasEmbeddings || projectionMode !== 'raw'}
              max={Math.max(0, maxDimension)}
              min="0"
              onChange={(event) =>
                updateRawDimension(event.currentTarget.value, setRawYDimension)
              }
              type="number"
              value={Math.min(rawYDimension, Math.max(0, maxDimension))}
            />
          </label>
        </div>
      </div>

      {errorMessage ? <p className="embedding-error">{errorMessage}</p> : null}

      <div className="embedding-layout">
        <div className="embedding-plot">
          <svg
            aria-label={t`Two-dimensional projection of word embeddings`}
            role="img"
            viewBox="0 0 100 100"
          >
            {points.length > 0 ? (
              <>
                <text className="embedding-axis-label" x="50" y="98">
                  {projectionMode === 'raw'
                    ? t`Dimension ${rawXDimension}`
                    : t`Principal component 1`}
                </text>
                <text
                  className="embedding-axis-label embedding-axis-label-y"
                  transform="rotate(-90 4 50)"
                  x="4"
                  y="50"
                >
                  {projectionMode === 'raw'
                    ? t`Dimension ${rawYDimension}`
                    : t`Principal component 2`}
                </text>
              </>
            ) : null}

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
              Real embedding vectors usually contain hundreds of dimensions.
              This view projects them down to two so we can inspect the
              neighborhood.
            </Trans>
          </p>
        </aside>
      </div>
    </section>
  )
}
