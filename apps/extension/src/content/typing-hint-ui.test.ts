// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTypingHintUi, TYPING_HINT_HOST_ID } from './typing-hint-ui'

const BOX = { left: 10, right: 20, top: 30, bottom: 50 }

function setup() {
  const onApply = vi.fn()
  const onDismiss = vi.fn()
  const labels = { apply: 'Fix keyboard layout', dismiss: 'Dismiss' }
  const ui = createTypingHintUi({ dir: 'rtl', labels, onApply, onDismiss })
  ui.show(BOX, '<b>مرحبا</b>')
  const root = document.getElementById(TYPING_HINT_HOST_ID)!.shadowRoot!
  return { ui, onApply, onDismiss, root }
}

afterEach(() => document.getElementById(TYPING_HINT_HOST_ID)?.remove())

describe('typing hint UI', () => {
  it('shows the preview as plain text and names the action for assistive technology', () => {
    const { root } = setup()
    const apply = root.querySelector('button.apply')!
    expect(root.querySelector('b')).toBeNull()
    expect(apply.getAttribute('aria-label')).toBe('Fix keyboard layout: <b>مرحبا</b>')
    expect(root.querySelector('button.dismiss')!.getAttribute('aria-label')).toBe('Dismiss')
    expect(root.querySelector<HTMLElement>('.preview')!.dir).toBe('auto')
  })

  it('never takes focus from the field being typed in', () => {
    const { root } = setup()
    for (const button of root.querySelectorAll('button')) {
      expect(button.tabIndex).toBe(-1)
      expect(button.dispatchEvent(new MouseEvent('mousedown', { cancelable: true }))).toBe(false)
    }
  })

  it('replaces an earlier hint instead of stacking', () => {
    const { ui } = setup()
    ui.show(BOX, 'hello')
    expect(document.querySelectorAll(`#${TYPING_HINT_HOST_ID}`)).toHaveLength(1)
  })
})
