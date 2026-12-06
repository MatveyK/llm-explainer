import type { ReactNode } from 'react'

type ChapterFrameProps = {
  children: ReactNode
  eyebrow?: ReactNode
  id: string
  title: ReactNode
}

export function ChapterFrame({
  children,
  eyebrow,
  id,
  title,
}: ChapterFrameProps) {
  return (
    <section className="chapter" id={id} aria-labelledby={`${id}-title`} tabIndex={-1}>
      {eyebrow && <p className="chapter-eyebrow">{eyebrow}</p>}
      <h2 id={`${id}-title`}>{title}</h2>
      <div className="chapter-body">{children}</div>
    </section>
  )
}
