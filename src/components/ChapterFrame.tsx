import type { ReactNode, Ref } from 'react'

type ChapterFrameProps = {
  ref?: Ref<HTMLElement>
  children: ReactNode
  eyebrow: ReactNode
  id: string
  title: ReactNode
}

export function ChapterFrame({
  ref,
  children,
  eyebrow,
  id,
  title,
}: ChapterFrameProps) {
  return (
    <section ref={ref} className="chapter" id={id} aria-labelledby={`${id}-title`}>
      <p className="chapter-eyebrow">{eyebrow}</p>
      <h2 id={`${id}-title`}>{title}</h2>
      <div className="chapter-body">{children}</div>
    </section>
  )
}
