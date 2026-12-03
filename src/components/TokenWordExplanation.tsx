import { useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './TokenWordExplanation.css'

const examples = {
  en: {
    vocabulary: { rain: 17, coat: 42, fall: 8 },
    words: [['rain'], ['rain', 'coat'], ['rain', 'fall']],
    explainedWordIndex: 1,
  },
  fr: {
    vocabulary: { bon: 17, jour: 42, soir: 8 },
    words: [['bon'], ['bon', 'jour'], ['bon', 'soir'], ['bon', 'bon']],
    explainedWordIndex: 3,
  },
}

export function TokenWordExplanation() {
  const { i18n } = useLingui()
  const { words, explainedWordIndex, vocabulary } = examples[i18n.locale === 'fr' ? 'fr' : 'en']
  const tokenIds: Record<string, number> = vocabulary
  const [selectedIndex, setSelectedIndex] = useState(1)
  const entries = Object.entries(vocabulary)
  const [word, id] = entries[selectedIndex]
  const explainedPieces = words[explainedWordIndex]
  const compound = explainedPieces.join('')
  const [firstId, secondId] = explainedPieces.map(piece => tokenIds[piece])

  return (
    <>
      <figure className="token-word-explanation" aria-labelledby="token-id-title">
        <figcaption>
          <h3 id="token-id-title"><Trans>How words become numbers</Trans></h3>
          <p>
            <Trans>
              Take the word <strong>{word}</strong>. Here, the whole word becomes one token.
              Other words can split into several tokens. Each token has its own number, called an ID.
              Every time the token <strong>{word}</strong> appears, the model receives <strong>{id}</strong>.
            </Trans>
          </p>
        </figcaption>

        <ol className="token-id-flow" role="list" aria-labelledby="token-id-title">
          <li>
            <div className="token-id-paper">
              <select
                id="token-example-word"
                value={selectedIndex}
                onChange={event => setSelectedIndex(event.currentTarget.selectedIndex)}
              >
                {entries.map(([piece], index) => <option key={piece} value={index}>{piece}</option>)}
              </select>
            </div>
            <label htmlFor="token-example-word"><Trans>Choose a word</Trans></label>
          </li>
          <li>
            <span className="token-id-chip">{word}</span>
            <span><Trans>Token</Trans></span>
          </li>
          <li>
            <output className="token-id-number" htmlFor="token-example-word" aria-labelledby="token-id-label">{id}</output>
            <span id="token-id-label"><Trans>Token ID</Trans></span>
          </li>
        </ol>
      </figure>

      <figure className="token-word-explanation" aria-labelledby="token-word-title">
        <figcaption>
          <h3 id="token-word-title"><Trans>One word can become several tokens</Trans></h3>
          <p>
            <Trans>
              Imagine giving every word in a dictionary its own token. You’d need one token
              for <strong>rain</strong>, another for <strong>raincoat</strong>, and another for <strong>rainfall</strong>.
              That’s a lot of unique tokens!
            </Trans>
          </p>
          <p>
            <Trans>
              Now look at <strong>rainfall</strong>. A tokenizer can split it into two pieces, <strong>rain</strong> and <strong>fall</strong>.
              It can reuse <strong>rain</strong> in <strong>raincoat</strong> and <strong>fall</strong> in <strong>waterfall</strong>.
            </Trans>
          </p>
        </figcaption>

        <table className="token-word-splits" aria-labelledby="token-word-title">
          <thead>
            <tr>
              <th scope="col"><Trans>Word</Trans></th>
              <th scope="col"><Trans>Tokens</Trans></th>
              <th scope="col"><Trans>Token IDs</Trans></th>
            </tr>
          </thead>
          <tbody>
            {words.map(pieces => {
              const word = pieces.join('')
              return (
                <tr key={word}>
                  <th scope="row">{word}</th>
                  <td>
                    <span className="token-word-arrow" aria-hidden="true">→</span>
                    {pieces.map((piece, index) => <span className="token-word-piece" key={index}>{piece}</span>)}
                  </td>
                  <td>{pieces.map(piece => tokenIds[piece]).join(', ')}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <p>
          <Trans>
            Thus the word <strong>{compound}</strong> becomes two numbers, <strong>{firstId}</strong> and <strong>{secondId}</strong>.
          </Trans>
        </p>
        <p><Trans>Reusing pieces lets a smaller list of tokens cover many different words.</Trans></p>
        <p className="token-word-footnote">
          <Trans>
            These IDs belong to our example vocabulary. Real tokenizers learn reusable pieces
            from patterns in their training text. Try the tokenizer below to see its pieces and IDs.
          </Trans>
        </p>
      </figure>
    </>
  )
}
