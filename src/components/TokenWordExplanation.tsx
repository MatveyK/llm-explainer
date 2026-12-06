import { useState } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import './TokenWordExplanation.css'

type WordExample = {
  vocabulary: Record<string, number>
  words: Record<string, string[]>
  defaultWord: string
}

const examples: Record<'fr' | 'en', WordExample> = {
  fr: {
    vocabulary: { re: 1, mi: 2, se: 3, s: 4 },
    words: {
      mi: ['mi'],
      se: ['se'],
      ses: ['se', 's'],
      mis: ['mi', 's'],
      mise: ['mi', 'se'],
      mises: ['mi', 'se', 's'],
      mire: ['mi', 're'],
      mires: ['mi', 're', 's'],
      semi: ['se', 'mi'],
      semis: ['se', 'mi', 's'],
      remis: ['re', 'mi', 's'],
      remise: ['re', 'mi', 'se'],
      remises: ['re', 'mi', 'se', 's'],
    },
    defaultWord: 'remise',
  },
  en: {
    vocabulary: { rain: 17, coat: 42, fall: 8 },
    words: { rain: ['rain'], raincoat: ['rain', 'coat'], rainfall: ['rain', 'fall'] },
    defaultWord: 'raincoat',
  },
}

export function TokenWordExplanation() {
  const { i18n } = useLingui()
  const locale = i18n.locale === 'fr' ? 'fr' : 'en'
  const example = examples[locale]

  return (
    <>
      <figure className="token-word-explanation" aria-labelledby="token-word-title">
        <figcaption>
          <h3 id="token-word-title"><Trans>A word can be one token or several.</Trans></h3>
          <p>
            <Trans>
              Imagine a French dictionary with 135,000 words. If each word had its own token,
              the vocabulary would need 135,000 different tokens. By reusing word fragments,
              we can build many words with a smaller vocabulary.
            </Trans>
          </p>
          <p>
            <Trans>
              These three fragments can form several English words. Both “raincoat” and
              “rainfall” start with “rain” and end with a different fragment.
            </Trans>
          </p>
        </figcaption>
        <ul className="token-word-fragments" role="list">
          {Object.keys(example.vocabulary).map(piece => <li className="token-word-piece" key={piece}>{piece}</li>)}
        </ul>
        <table className="token-word-splits" aria-labelledby="token-word-title">
          <thead>
            <tr>
              <th scope="col"><Trans>Word formed</Trans></th>
              <th scope="col"><Trans>Assembly</Trans></th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(example.words).map(([word, pieces]) => (
              <tr key={word}>
                <th scope="row">{word}</th>
                <td>{pieces.join(' + ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figure>

      <TokenIdExplanation key={locale} example={example} />
    </>
  )
}

function TokenIdExplanation({ example }: { example: WordExample }) {
  const { vocabulary, words, defaultWord } = example
  const [word, setWord] = useState(defaultWord)
  const pieces = words[word]

  return (
    <figure className="token-word-explanation" aria-labelledby="token-id-title">
      <figcaption>
        <h3 id="token-id-title"><Trans>How do words become numbers?</Trans></h3>
        <p>
          <Trans>
            Each token in the tokenizer’s vocabulary has a unique number called its ID.
            The model receives one number per token, in the order the tokens appear in the word.
          </Trans>
        </p>
      </figcaption>

      <ul className="token-word-fragments" role="list">
        {Object.entries(vocabulary).map(([piece, id]) => (
          <li className="token-word-piece" key={piece}>{piece} = {id}</li>
        ))}
      </ul>
      <ol className="token-id-flow" role="list" aria-labelledby="token-id-title">
        <li>
          <select id="token-example-word" value={word} onChange={event => setWord(event.currentTarget.value)}>
            {Object.keys(words).map(option => <option key={option}>{option}</option>)}
          </select>
          <label htmlFor="token-example-word"><Trans>Choose a word</Trans></label>
        </li>
        <li>
          <span className="token-id-chip">{pieces.join(' + ')}</span>
          <span><Trans>Tokens</Trans></span>
        </li>
        <li>
          <output className="token-id-number" htmlFor="token-example-word" aria-labelledby="token-id-label">
            [{pieces.map(piece => vocabulary[piece]).join(', ')}]
          </output>
          <span id="token-id-label"><Trans>Token IDs</Trans></span>
        </li>
      </ol>
      <p className="token-word-footnote">
        <Trans>
          We chose these IDs for this example. Try the tokenizer below to see
          which tokens and IDs it uses for the same word.
        </Trans>
      </p>
    </figure>
  )
}
