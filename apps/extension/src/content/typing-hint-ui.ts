import TOKENS from '@layout-fixer/ui/tokens.css?inline'
import { type Box, placeHint } from './selection/placement'
import { element, pointerButton, svg } from './selection/selection-ui'
import { ICON_SVG } from './selection/selection-ui.styles'

export const TYPING_HINT_HOST_ID = 'layout-fixer-typing-hint'

const STYLES = `${TOKENS}
  :host { all: initial; }
  .hint {
    position: fixed; z-index: var(--lf-z-page-overlay); box-sizing: border-box;
    display: flex; align-items: center; gap: 2px; max-width: min(360px, calc(100vw - 16px)); padding: 4px;
    border-radius: var(--lf-radius-lg); background: var(--lf-material); color: var(--lf-label);
    -webkit-backdrop-filter: var(--lf-material-filter); backdrop-filter: var(--lf-material-filter);
    box-shadow: var(--lf-shadow-float);
    font: var(--lf-text-callout)/1.4 var(--lf-font); -webkit-font-smoothing: antialiased;
    animation: appear var(--lf-duration-fast) var(--lf-ease);
  }
  button {
    border: 0; border-radius: var(--lf-radius-sm); background: none; font: inherit; color: inherit; cursor: pointer;
  }
  button:hover { background: var(--lf-accent); color: var(--lf-label-on-accent); }
  .apply { display: flex; align-items: center; gap: 8px; min-width: 0; padding-block: 4px; padding-inline: 4px 8px; }
  .apply svg { flex: none; width: 22px; height: 22px; }
  .preview { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dismiss { display: grid; place-items: center; flex: none; width: 26px; height: 26px; padding: 0; }
  @media (pointer: coarse) {
    .apply { min-height: 44px; }
    .dismiss { width: 44px; height: 44px; }
  }
  @media (prefers-reduced-motion: reduce) { .hint { animation: none; } }
  @keyframes appear { from { opacity: 0; } }
`

const CLOSE_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
  <path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/>
</svg>`

export interface TypingHintUiOptions {
  readonly dir: 'ltr' | 'rtl'
  readonly labels: { readonly apply: string; readonly dismiss: string }
  readonly onApply: () => void
  readonly onDismiss: () => void
}

export interface TypingHintUi {
  readonly show: (anchor: Box, preview: string) => void
  readonly hide: () => void
  readonly isShown: () => boolean
  readonly owns: (node: EventTarget | null) => boolean
}

function buildHint(preview: string, { dir, labels, onApply, onDismiss }: TypingHintUiOptions): HTMLElement {
  const hint = element('div', 'hint')
  hint.dir = dir
  const text = element('span', 'preview', preview)
  text.dir = 'auto'
  const apply = pointerButton('apply', onApply)
  apply.setAttribute('aria-label', `${labels.apply}: ${preview}`)
  apply.title = labels.apply
  apply.append(svg(ICON_SVG), text)
  const dismiss = pointerButton('dismiss', onDismiss)
  dismiss.setAttribute('aria-label', labels.dismiss)
  dismiss.title = labels.dismiss
  dismiss.append(svg(CLOSE_SVG))
  hint.append(apply, dismiss)
  return hint
}

export function createTypingHintUi(options: TypingHintUiOptions): TypingHintUi {
  let host: HTMLElement | null = null

  function hide(): void {
    host?.remove()
    host = null
  }

  function show(anchor: Box, preview: string): void {
    hide()
    host = document.createElement('div')
    host.id = TYPING_HINT_HOST_ID
    const hint = buildHint(preview, options)
    host.attachShadow({ mode: 'open' }).append(element('style', '', STYLES), hint)
    document.documentElement.append(host)
    const { width, height } = hint.getBoundingClientRect()
    const { left, top } = placeHint(anchor, { width: window.innerWidth, height: window.innerHeight }, { width, height })
    hint.style.left = `${left}px`
    hint.style.top = `${top}px`
  }

  return { show, hide, isShown: () => host !== null, owns: (node) => host !== null && node === host }
}
