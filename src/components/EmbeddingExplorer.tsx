import { useMemo, useState } from 'react'
import { PCA } from 'ml-pca'

type WordPoint = {
  color: string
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
    x:
      vectors.length === 2
        ? coordinates[index][0]
        : normalizeRange(coordinates[index][0], minX, maxX),
    y:
      vectors.length === 2
        ? coordinates[index][1]
        : 100 - normalizeRange(coordinates[index][1], minY, maxY),
    color: dynamicColors[index % dynamicColors.length],
  }))
}

export default function EmbeddingExplorer() {
  const [input, setInput] = useState('')
  const [points, setPoints] = useState<WordPoint[]>([])
  const [selectedLabel, setSelectedLabel] = useState('')
  const [message, setMessage] = useState(
    'Enter at least two words or short phrases to project them on the map.',
  )
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const selected = points.find((point) => point.label === selectedLabel)
  const neighbors = useMemo(
    () => (selected ? findNeighbors(selected, points) : []),
    [points, selected],
  )
  const neighborLabels = new Set(neighbors.map((neighbor) => neighbor.label))
  const vectorPreview = selected?.vector.slice(0, 8) ?? []

  async function embedWords() {
    const labels = parseWords(input)

    setError('')

    if (labels.length < 2) {
      setError('Enter at least two unique words or phrases to draw the map.')
      return
    }

    setIsLoading(true)
    setMessage('Loading the embedding model...')

    try {
      const extractor = await getExtractor()

      setMessage('Embedding words and projecting them...')

      const output = (await extractor(labels, {
        pooling: 'mean',
        normalize: true,
      })) as TensorLike
      const vectors = coerceVectors(output)
      const projectedPoints = projectVectors(labels, vectors)

      setPoints(projectedPoints)
      setSelectedLabel(projectedPoints[0].label)
      setMessage(
        `Projected ${projectedPoints.length} word${
          projectedPoints.length === 1 ? '' : 's'
        } with ${MODEL_ID}.`,
      )
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'The embedding model could not be loaded.',
      )
      setMessage('The previous map is still shown.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <section className="embedding-explorer" aria-labelledby="embedding-explorer-title">
      <div className="embedding-explorer-header">
        <div>
          <h3 id="embedding-explorer-title">Explore embeddings</h3>
          <p>{message}</p>
        </div>
        <button disabled={isLoading} onClick={embedWords} type="button">
          {isLoading ? 'Embedding...' : 'Embed'}
        </button>
      </div>

      <label className="embedding-input">
        <span>Words or short phrases</span>
        <textarea
          disabled={isLoading}
          onChange={(event) => setInput(event.currentTarget.value)}
          rows={3}
          value={input}
        />
      </label>

      {error ? <p className="embedding-error">{error}</p> : null}

      <div className="embedding-layout">
        <div className="embedding-plot">
          <svg
            aria-label="Two-dimensional projection of word embeddings"
            role="img"
            viewBox="0 0 100 100"
          >
            {selected
              ? neighbors.map((neighbor) => (
              <line
                className="embedding-connection"
                key={`${selected.label}-${neighbor.label}`}
                opacity="0.65"
                stroke={selected.color}
                strokeDasharray="1.5 1.5"
                strokeWidth="0.55"
                x1={selected.x}
                x2={neighbor.x}
                y1={selected.y}
                y2={neighbor.y}
              />
                ))
              : null}

            {points.map((point) => {
              const isSelected = point.label === selected?.label
              const isNeighbor = neighborLabels.has(point.label)

              return (
                <g
                  aria-label={`Select ${point.label}`}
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
                    opacity={isSelected || isNeighbor ? 1 : 0.42}
                    r={isSelected ? 3.3 : isNeighbor ? 2.5 : 1.9}
                    stroke={isSelected ? 'white' : 'none'}
                    strokeWidth={isSelected ? 0.8 : 0}
                  />
                  <text
                    fill={isSelected || isNeighbor ? '#202331' : '#858a9d'}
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
          <div className="embedding-label">Selected word</div>
          <div className="embedding-selected-word">
            {selected ? selected.label : 'None'}
          </div>

          <div className="embedding-label">Vector preview</div>
          <div className="embedding-vector">
            {vectorPreview.map((value, index) => (
              <span key={`${selected?.label ?? 'empty'}-${index}`}>
                {value.toFixed(2)}
              </span>
            ))}
          </div>

          <div className="embedding-label">Nearest words</div>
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
            Real embedding vectors usually contain hundreds of dimensions. This
            view projects them down to two so we can inspect the neighborhood.
          </p>
        </aside>
      </div>
    </section>
  )
}
