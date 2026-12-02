import { Trans, useLingui } from '@lingui/react/macro'
import artwork from '../assets/training-sources.svg?no-inline'
import './TrainingDataSources.css'

export function TrainingDataSources() {
  const { t } = useLingui()
  const sources = [
    { icon: 'books', name: t`Books`, example: t`Novels and textbooks` },
    { icon: 'web', name: t`Web pages`, example: t`Wikipedia articles, recipes, and blog posts` },
    { icon: 'paper', name: t`Research papers`, example: t`A scientist’s written account of an experiment` },
    { icon: 'code', name: t`Computer code`, example: t`Programs people share, along with comments explaining how they work` },
  ]

  return (
    <figure className="training-demo training-sources">
      <figcaption className="training-demo__header">
        <h3><Trans>Where does the training text come from?</Trans></h3>
      </figcaption>
      <div className="training-sources__flow">
        <ul className="training-sources__list" role="list">
          {sources.map(({ icon, name, example }) => (
            <li key={icon}>
              <div>
                <strong>{name}</strong>
                <span>{example}</span>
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
      <p className="training-sources__note"><Trans>People select and filter material from sources like these. The mix is different for each model.</Trans></p>
    </figure>
  )
}
