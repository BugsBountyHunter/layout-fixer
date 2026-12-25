import { fix, mistypedTailStart } from '@layout-fixer/core/converter'
import type { ArabicLayoutId } from '@layout-fixer/core/layouts'
import { textBeforeCaret } from './caret'
import type { Box } from './selection/placement'
import { isTextField } from './text-fields'

/** One odd word is often a name or a code; two in a row are the wrong keyboard. */
const MIN_WORDS = 2
/** Keeps a pause cheap in very long documents. */
const MAX_LENGTH = 5000
const SENSITIVE_AUTOCOMPLETE = /(^|\s)(current-password|new-password|one-time-code|cc-\S+)(\s|$)/i

export interface TypedTail {
  /** The mistyped words right before the caret. */
  readonly text: string
  readonly preview: string
  readonly anchor: Box
}

interface Typed {
  readonly before: string
  readonly anchor: Box
}

/** Text up to a caret that ends a word; inside a word the fix would cover more than was judged here. */
function readTyped(): Typed | null {
  const active = document.activeElement
  if (isTextField(active)) {
    const caret = active.selectionEnd ?? 0
    if (SENSITIVE_AUTOCOMPLETE.test(active.getAttribute('autocomplete') ?? '')) return null
    if (active.selectionStart !== caret || /\S/.test(active.value[caret] ?? '')) return null
    return { before: active.value.slice(0, caret), anchor: active.getBoundingClientRect() }
  }
  const selection = window.getSelection()
  if (!(active instanceof HTMLElement) || !active.isContentEditable || !selection?.isCollapsed) return null
  if (selection.rangeCount === 0 || !active.contains(selection.focusNode)) return null
  const { focusNode, focusOffset } = selection
  if (focusNode instanceof Text && /\S/.test(focusNode.data[focusOffset] ?? '')) return null
  const range = selection.getRangeAt(0)
  return {
    before: textBeforeCaret(active, range),
    anchor: range.getClientRects()[0] ?? active.getBoundingClientRect(),
  }
}

export function readTypedTail(layout: ArabicLayoutId): TypedTail | null {
  const typed = readTyped()
  if (!typed) return null
  const before = typed.before.slice(-MAX_LENGTH)
  const start = mistypedTailStart(before, { layout })
  if (start === null) return null
  const text = before.slice(start).trimEnd()
  if (text.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length < MIN_WORDS) return null
  return { text, preview: fix(text, { layout }).text, anchor: typed.anchor }
}
