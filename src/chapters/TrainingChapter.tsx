import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'
import { TrainingSimulation } from '../components/TrainingSimulation'
import { generationSessions } from '../lib/predictionModel'
import { authorFileResource } from '../lib/preloadModels'
import { AuthorStyleDemo } from '../components/AuthorStyleDemo'

export function TrainingChapter() {
  const chapter = useRef<HTMLElement>(null)
  const fileStatus = useSyncExternalStore(authorFileResource.subscribe, authorFileResource.getStatus, authorFileResource.getStatus)

  useEffect(() => {
    if (fileStatus === 'idle' || fileStatus === 'loading' || !chapter.current || !window.IntersectionObserver) return
    let visit: AbortController | undefined
    const observer = new IntersectionObserver(entries => {
      const visible = entries[entries.length - 1].isIntersecting
      if (visible && !visit) {
        visit = new AbortController()
        // Generate retries a failed background initialization through the same session.
        void generationSessions.prepare('author', visit.signal).catch(() => {})
      } else if (!visible) {
        visit?.abort()
        visit = undefined
      }
    })
    observer.observe(chapter.current)
    return () => { observer.disconnect(); visit?.abort() }
  }, [fileStatus])

  return (
    <ChapterFrame
      ref={chapter}
      eyebrow={<Trans>Chapter 3</Trans>}
      id="training"
      title={<Trans>Data and Training</Trans>}
    >
      <p>
        <Trans>
          Where do the probabilities in the previous chapter come from? A model
          contains <mark className="keyword-highlight keyword-highlight-blue">parameters</mark>:
          numbers that shape how it processes text. During <mark className="keyword-highlight keyword-highlight-green">training</mark>,
          it predicts the next token in a text, then compares its probabilities
          with the token that actually follows. Giving that token a low
          probability produces a larger prediction error, called the loss.
        </Trans>
      </p>
      <p>
        <Trans>
          The training algorithm adjusts the parameters to reduce this error.
          Repeating this process across many texts teaches the model patterns
          of language, facts, and styles. During generation, those learned
          parameters stay fixed: the context changes with each new token,
          and the model calculates new probabilities from it.
        </Trans>
      </p>
      <TrainingSimulation />
      <h3><Trans>Learning a style, or giving it context?</Trans></h3>
      <p>
        <Trans>
          Training also exposes a model to different ways of writing. Further
          training on examples of a particular style can adjust its parameters
          so that this style becomes more natural to it. This is called
          <mark className="keyword-highlight keyword-highlight-yellow"> fine-tuning</mark>.
        </Trans>
      </p>
      <p>
        <Trans>
          We can also describe the desired style in an existing model's
          <mark className="keyword-highlight keyword-highlight-red"> context</mark>.
          It follows these instructions using what it has already learned. Try this
          below: the author changes with the language, but the model's
          parameters do not change. These instructions guide this reply; they
          do not permanently teach the model a new style.
        </Trans>
      </p>
      <AuthorStyleDemo />
    </ChapterFrame>
  )
}
