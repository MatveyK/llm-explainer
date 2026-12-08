import { useEffect, useRef } from 'react'
import { Trans, useLingui } from '@lingui/react/macro'
import { showChaptersFiveAndSix } from '../chapters/visibility'

export function ContentsNav() {
  const { t } = useLingui()
  const disclosure = useRef<HTMLDetailsElement>(null)
  const trigger = useRef<HTMLElement>(null)

  useEffect(() => {
    function dismissOutside(event: PointerEvent) {
      const menu = disclosure.current
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) {
        menu.open = false
      }
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [])

  return (
    <nav aria-label={t`Contents`} className="site-nav">
      <details
        ref={disclosure}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            event.currentTarget.open = false
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && event.currentTarget.open) {
            event.currentTarget.open = false
            trigger.current?.focus()
          }
        }}
      >
        <summary ref={trigger}><Trans>Contents</Trans></summary>
        <div
          className="contents-panel"
          onClick={(event) => {
            if (disclosure.current && event.target instanceof Element && event.target.closest('a')) {
              disclosure.current.open = false
            }
          }}
        >
          <a href="#introduction"><Trans>Introduction</Trans></a>
          <ol>
            <li><a href="#generation"><Trans>Token generation</Trans></a></li>
            <li><a href="#training"><Trans>Data and Training</Trans></a></li>
            <li><a href="#tokens"><Trans>Tokenization</Trans></a></li>
            <li><a href="#embeddings"><Trans>Word embeddings</Trans></a></li>
            {showChaptersFiveAndSix && (
              <>
                <li><a href="#attention"><Trans>Attention</Trans></a></li>
                <li><a href="#conclusion"><Trans>Conclusion</Trans></a></li>
              </>
            )}
          </ol>
          {!showChaptersFiveAndSix && <a href="#model-map"><Trans>Inside the model</Trans></a>}
        </div>
      </details>
    </nav>
  )
}
