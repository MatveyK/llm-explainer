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
    vocabulary: { re: 137, mi: 824, se: 56, s: 19 },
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
          <h3 id="token-word-title"><Trans>A word becomes one or more tokens.</Trans></h3>
          <p>
            <Trans>
              With just three tokens, we can write “rain”, “raincoat”, and “rainfall”.
              By combining tokens this way, a model can represent the words in an entire
              dictionary with a much smaller <mark className="keyword-highlight keyword-highlight-red">vocabulary</mark> of tokens.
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
        <h3 id="token-id-title"><Trans>A word becomes one or more numbers.</Trans></h3>
        <p>
          <Trans>
            Each token has a <mark className="keyword-highlight keyword-highlight-red">unique number</mark>. We replace the
            word with those numbers
            in the order the tokens appear.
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
        <Trans>These numbers are examples. Try the same word in the tokenizer below.</Trans>
      </p>
    </figure>
  )
}
