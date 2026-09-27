import { Trans } from '@lingui/react/macro'
import { ChapterFrame } from '../components/ChapterFrame'

export function TrainingChapter() {
  return (
    <ChapterFrame
      eyebrow={<Trans>Chapter 3</Trans>}
      id="training"
      title={<Trans>Training</Trans>}
    >
      {null}
    </ChapterFrame>
  )
}
