import { Plural, Trans, useLingui } from '@lingui/react/macro'
import './TokenWordExplanation.css'

// Deliberately small teaching vocabularies, not predictions of the live tokenizer.
const examples = {
  en: [
    { text: 'play', pieces: ['play'] },
    { text: 'replaying', pieces: ['re', 'play', 'ing'] },
    { text: 'replaying!', pieces: ['re', 'play', 'ing', '!'] },
  ],
  fr: [
    { text: 'jouer', pieces: ['jouer'] },
    { text: 'rejouer', pieces: ['re', 'jouer'] },
    { text: 'rejouer !', pieces: ['re', 'jouer', ' !'] },
  ],
}

export function TokenWordExplanation() {
  const { i18n, t } = useLingui()
  const rows = examples[i18n.locale === 'fr' ? 'fr' : 'en']
  const sharedPiece = rows[0].pieces[0]

  return (
    <figure className="token-word-explanation" aria-labelledby="token-word-title">
      <figcaption>
        <h3 id="token-word-title"><Trans>Why one word can become several tokens</Trans></h3>
        <p>
          <Trans>
            A tokenizer has a fixed vocabulary of text pieces. Reusing pieces lets
            it represent many more words than it could store as whole words.
          </Trans>
        </p>
      </figcaption>

      <div className="token-word-comparison">
        <div className="token-word-headings" aria-hidden="true">
          <span><Trans>Text we read</Trans></span>
          <span><Trans>Pieces the model receives</Trans></span>
        </div>
        <ol className="token-word-examples" aria-label={t`Illustrative word-to-token mappings`}>
          {rows.map(({ text, pieces }, index) => (
            <li className="token-word-example" key={text}>
              <div className="token-word-source">
                <strong lang={i18n.locale === 'fr' ? 'fr' : 'en'}>{text}</strong>
                <span><Trans>1 word</Trans></span>
              </div>
              <span className="token-word-arrow" aria-hidden="true">→</span>
              <div className="token-word-result">
                <ol className="token-word-pieces" aria-label={t`Tokens for ${text}`}>
                  {pieces.map((piece, pieceIndex) => (
                    <li
                      className="token-word-piece"
                      data-shared={piece === sharedPiece}
                      key={pieceIndex}
                    >
                      <bdi>{piece}</bdi>
                    </li>
                  ))}
                </ol>
                <span className="token-word-count">
                  <Plural value={pieces.length} one="# token" other="# tokens" />
                </span>
                <p className="token-word-reason">
                  {index === 0 ? <Trans>A whole word can be one vocabulary entry.</Trans>
                    : index === 1 ? <Trans>The same piece can be reused inside a longer word.</Trans>
                      : <Trans>Punctuation takes a token too. Spaces can be part of a token.</Trans>}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="token-word-takeaway">
        <span className="token-word-piece" data-shared="true"><bdi>{sharedPiece}</bdi></span>
        <p><Trans>Same piece, reused across words. No separate vocabulary entry is needed for every whole word.</Trans></p>
      </div>
      <p className="token-word-footnote">
        <Trans>
          Simplified examples, not the live tokenizer's output. Real splits depend
          on patterns learned from text, not necessarily syllables or meaningful
          word parts. Try your own phrase below.
        </Trans>
      </p>
    </figure>
  )
}
