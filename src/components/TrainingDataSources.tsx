import { Trans, useLingui } from '@lingui/react/macro'
import './TrainingDataSources.css'

export function TrainingDataSources() {
  const { t } = useLingui()
  const sources = [
    { name: t`Books`, example: t`Novels and textbooks` },
    { name: t`Web pages`, example: t`Wikipedia articles, recipes, and blog posts` },
    { name: t`Research papers`, example: t`A scientist’s written account of an experiment` },
    { name: t`Computer code`, example: t`Programs people share, along with comments explaining how they work` },
  ]

  return (
    <figure className="training-demo training-sources">
      <figcaption className="training-demo__header">
        <h3><Trans>Where does the training text come from?</Trans></h3>
      </figcaption>
      <div className="training-sources__flow">
        <ul className="training-sources__list" role="list">
          {sources.map(({ name, example }) => (
            <li key={name}>
              <div className="training-panel training-sources__card">
                <strong>{name}</strong>
                <span>{example}</span>
              </div>
            </li>
          ))}
        </ul>
        <div className="training-panel training-example training-sources__collection">
          <strong><Trans>Training data</Trans></strong>
          <p><Trans>People select and filter material from sources like these. The mix is different for each model.</Trans></p>
        </div>
      </div>
    </figure>
  )
}
