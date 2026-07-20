import type { ReactNode } from 'react'

type DemoPanelProps = {
  children: ReactNode
  caption: ReactNode
  title: ReactNode
}

export function DemoPanel({ children, caption, title }: DemoPanelProps) {
  return (
    <figure className="demo-panel">
      <figcaption>
        <span>{title}</span>
        <p>{caption}</p>
      </figcaption>
      <div className="demo-stage">{children}</div>
    </figure>
  )
}
