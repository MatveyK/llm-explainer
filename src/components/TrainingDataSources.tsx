import { Trans, useLingui } from '@lingui/react/macro'
import artwork from '../assets/training-sources.svg?no-inline'
import './TrainingDataSources.css'

export function TrainingDataSources() {
  const { t } = useLingui()
  const sources = [
    { icon: 'internet', name: t`Internet`, example: t`Wikipedia, news sites, blogs, forums… All kinds of web content get collected on a massive scale.` },
    { icon: 'books', name: t`Books`, example: t`Novels and textbooks` },
    { icon: 'paper', name: t`Research papers`, example: t`Scientific research` },
    { icon: 'code', name: t`Computer programs`, example: t`Code shared online` },
    { icon: 'more', name: t`And many other sources` },
  ]

  return (
    <figure className="training-demo training-sources">
      <figcaption className="training-demo__header">
        <h3><Trans>Where does the text data come from?</Trans></h3>
        <p><Trans>
          For many language models, the vast majority of{' '}
          <mark className="keyword-highlight keyword-highlight-green">training text</mark> comes from the internet.
        </Trans></p>
      </figcaption>
      <div className="training-sources__flow">
        <ul className="training-sources__list" role="list">
          {sources.map(({ icon, name, example }) => (
            <li key={icon} className={icon === 'internet' ? 'training-sources__primary' : undefined}>
              <div>
                <strong>{name}</strong>
                {example && <span>{example}</span>}
              </div>
              <svg viewBox="0 0 64 56" aria-hidden="true">
                <use href={`${artwork}#${icon}`} />
              </svg>
            </li>
          ))}
        </ul>
        <svg className="training-sources__trails" aria-hidden="true">
          <use className="training-sources__wide" href={`${artwork}#trails-wide`} />
          <use className="training-sources__narrow" href={`${artwork}#trails-narrow`} />
        </svg>
        <div className="training-sources__vacuum">
          <svg viewBox="0 0 300 200" aria-hidden="true">
            <use className="training-sources__wide" href={`${artwork}#intake-wide`} />
            <use className="training-sources__narrow" href={`${artwork}#intake-narrow`} />
            <use href={`${artwork}#canister`} />
          </svg>
          <strong><Trans>Training data</Trans></strong>
        </div>
      </div>
      <p className="training-sources__note"><Trans>The teams that train models choose texts from these sources. Their selections vary from model to model.</Trans></p>
    </figure>
  )
}
