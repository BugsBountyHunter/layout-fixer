import { t, uiDirection } from '../platform/i18n'
import { loadSettings, resolveLayout, type Settings, watchSettings } from '../platform/settings'
import { isMacPlatform } from '../platform/shortcut'
import { type Listener, listen } from './listen'
import { notify } from './notify'
import { fixActiveElement } from './replace'
import { requestLayoutSwitch } from './switch-layout'
import { readTypedTail } from './typed-tail'
import { createTypingHintUi, type TypingHintUi } from './typing-hint-ui'

const PAUSE_MS = 500

interface State {
  settings: Settings
  timer: ReturnType<typeof setTimeout> | undefined
  shownText: string | null
  /** Words the user declined to fix; no hint until they are gone, however much is typed after them. */
  dismissedText: string | null
}

const layoutOf = (state: State) => resolveLayout(state.settings, isMacPlatform(navigator))

function update(state: State, ui: TypingHintUi): void {
  const tail = readTypedTail(layoutOf(state))
  if (!tail || (state.dismissedText !== null && !tail.text.startsWith(state.dismissedText))) state.dismissedText = null
  if (!tail || state.dismissedText !== null) return
  state.shownText = tail.text
  ui.show(tail.anchor, tail.preview)
}

async function apply(state: State, ui: TypingHintUi): Promise<void> {
  ui.hide()
  const layout = layoutOf(state)
  // The page may have changed the field since; with no mistyped words left, the fix would convert all of it.
  if (!readTypedTail(layout)) return
  const result = await fixActiveElement({ layout })
  notify(result, state.settings)
  requestLayoutSwitch(result, state.settings, layout)
}

function pageListeners(state: State, ui: TypingHintUi, dismiss: () => void): Listener[] {
  const hide = () => {
    clearTimeout(state.timer)
    ui.hide()
  }
  const schedule = () => {
    hide()
    if (state.settings.typingHint) state.timer = setTimeout(() => update(state, ui), PAUSE_MS)
  }
  const onInput = (event: Event) => {
    const { isComposing, inputType } = event as InputEvent
    // Undoing a fix brings the mistyped words back on purpose.
    if (isComposing || inputType?.startsWith('history')) hide()
    else schedule()
  }
  const onKeyDown = (event: Event) => {
    if ((event as KeyboardEvent).key === 'Escape' && ui.isShown()) dismiss()
    else hide()
  }
  const capture = { capture: true }
  return [
    [document, 'input', onInput, capture],
    [document, 'compositionend', schedule, capture],
    [document, 'keydown', onKeyDown, capture],
    [document, 'pointerdown', (event) => !ui.owns(event.target) && hide(), capture],
    [document, 'focusout', hide, capture],
    // Only hides what is shown: a field scrolls itself as text outgrows it, which must not cancel the next hint.
    [window, 'scroll', () => ui.hide(), { capture: true, passive: true }],
    [window, 'resize', hide, { passive: true }],
  ]
}

/** Offers to fix words typed on the wrong layout once typing pauses. It never changes text by itself. */
export async function startTypingHint(): Promise<() => void> {
  const state: State = { settings: await loadSettings(), timer: undefined, shownText: null, dismissedText: null }
  const dismiss = () => {
    state.dismissedText = state.shownText
    ui.hide()
  }
  const ui = createTypingHintUi({
    dir: uiDirection(),
    labels: { apply: t('menuFix'), dismiss: t('dismiss') },
    onApply: () => void apply(state, ui),
    onDismiss: dismiss,
  })
  const unlisten = listen(pageListeners(state, ui, dismiss))
  const stop = () => {
    clearTimeout(state.timer)
    ui.hide()
  }
  const stopWatching = watchSettings((next) => {
    state.settings = next
    if (!next.typingHint) stop()
  })
  return () => {
    stop()
    stopWatching()
    unlisten()
  }
}
