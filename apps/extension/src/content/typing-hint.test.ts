// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Settings } from '../platform/settings'
import type { FixResult } from './replace'

const { fixActiveElement, loadSettings, watchSettings, sendMessage } = vi.hoisted(() => ({
  fixActiveElement: vi.fn<(options?: object) => Promise<FixResult>>(),
  loadSettings: vi.fn(),
  watchSettings: vi.fn(),
  sendMessage: vi.fn(async () => {}),
}))

vi.mock('./replace', () => ({ fixActiveElement }))
vi.mock('../platform/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../platform/settings')>()),
  loadSettings,
  watchSettings,
}))

const { startTypingHint } = await import('./typing-hint')
const { TYPING_HINT_HOST_ID } = await import('./typing-hint-ui')

const ENABLED = { arabicLayout: 'ar-pc', showToasts: true, typingHint: true, switchKeyboardLayout: true }
const MISTYPED = 'hgsghl ugd;l'

let stop: () => void = () => {}
let pushSettings: (settings: Partial<Settings>) => void = () => {}

const host = () => document.getElementById(TYPING_HINT_HOST_ID)
const button = (name: string) => host()!.shadowRoot!.querySelector<HTMLButtonElement>(`button.${name}`)!
const pause = () => vi.advanceTimersByTime(600)

function inputEvent(target: Element, init: InputEventInit = {}): void {
  target.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', ...init }))
}

function setValue(field: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  field.focus()
  field.value = text
  field.setSelectionRange(text.length, text.length)
}

function typeInto(text: string, html = '<input>'): HTMLInputElement {
  document.body.innerHTML = html
  const field = document.querySelector<HTMLInputElement>('input, textarea')!
  setValue(field, text)
  inputEvent(field)
  return field
}

beforeEach(async () => {
  vi.useFakeTimers()
  loadSettings.mockResolvedValue(ENABLED)
  watchSettings.mockImplementation((listener: typeof pushSettings) => {
    pushSettings = listener
    return () => {}
  })
  fixActiveElement.mockResolvedValue({ status: 'replaced', language: 'ar' })
  sendMessage.mockResolvedValue(undefined)
  vi.stubGlobal('chrome', { runtime: { sendMessage }, i18n: { getMessage: (key: string) => key } })
  stop = await startTypingHint()
})

afterEach(() => {
  stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
  document.body.innerHTML = ''
})

describe('typing hint — when it appears', () => {
  it('offers the corrected text after a pause in typing', () => {
    typeInto(`meeting at 5 ${MISTYPED}`)
    expect(host()).toBeNull()
    pause()
    expect(button('apply').textContent).toContain('السلام عليكم')
    expect(button('apply').textContent).not.toContain('meeting')
  })

  it('works in a textarea', () => {
    typeInto(MISTYPED, '<textarea></textarea>')
    pause()
    expect(host()).not.toBeNull()
  })

  it('works in a rich editor', () => {
    document.body.innerHTML = `<div contenteditable="true" tabindex="0">${MISTYPED}</div>`
    const editor = document.querySelector('div')!
    editor.focus()
    window.getSelection()!.collapse(editor.firstChild, MISTYPED.length)
    inputEvent(editor)
    pause()
    expect(host()).not.toBeNull()
  })

  it.each([
    ['one mistyped word', 'hgsghl'],
    ['correct English', 'hello my friend'],
    ['correct Arabic', 'السلام عليكم'],
    ['mistyped words followed by a correct one', `${MISTYPED} meeting`],
  ])('stays away for %s', (_, text) => {
    typeInto(text)
    pause()
    expect(host()).toBeNull()
  })

  it('stays away while the caret is inside a word or text is selected', () => {
    const field = typeInto(MISTYPED)
    field.setSelectionRange(9, 9)
    pause()
    expect(host()).toBeNull()

    field.setSelectionRange(0, MISTYPED.length)
    inputEvent(field)
    pause()
    expect(host()).toBeNull()
  })

  it.each([
    '<input type="password">',
    '<input autocomplete="current-password">',
    '<input autocomplete="new-password">',
    '<input autocomplete="section-a one-time-code">',
    '<input autocomplete="cc-name">',
  ])('never reads %s', (html) => {
    typeInto(MISTYPED, html)
    pause()
    expect(host()).toBeNull()
  })

  it('waits until an input method has finished composing', () => {
    const field = typeInto('')
    setValue(field, MISTYPED)
    inputEvent(field, { isComposing: true })
    pause()
    expect(host()).toBeNull()

    field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))
    pause()
    expect(host()).not.toBeNull()
  })

  it('still appears when the field itself scrolls to follow the text being typed', () => {
    const field = typeInto(MISTYPED)
    field.dispatchEvent(new Event('scroll'))
    pause()
    expect(host()).not.toBeNull()
  })

  it('does not offer the fix again right after the user undoes it', () => {
    const field = typeInto('')
    setValue(field, MISTYPED)
    inputEvent(field, { inputType: 'historyUndo' })
    pause()
    expect(host()).toBeNull()
  })
})

describe('typing hint — using it', () => {
  it('fixes the text with the chosen layout and asks for the keyboard switch', async () => {
    typeInto(MISTYPED)
    pause()
    button('apply').click()
    await vi.runAllTimersAsync()

    expect(fixActiveElement).toHaveBeenCalledExactlyOnceWith({ layout: 'ar-pc' })
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ language: 'ar', layout: 'ar-pc' }))
    expect(host()).toBeNull()
  })

  it('changes nothing when the mistyped words are gone by the time it is clicked', async () => {
    const field = typeInto(MISTYPED)
    pause()
    setValue(field, 'a correct sentence')
    button('apply').click()
    await vi.runAllTimersAsync()
    expect(fixActiveElement).not.toHaveBeenCalled()
  })

  it.each(['Escape', 'the dismiss button'])('stays away from the same words after %s', (how) => {
    const field = typeInto(MISTYPED)
    pause()
    if (how === 'Escape') field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    else button('dismiss').click()
    expect(host()).toBeNull()

    setValue(field, `${MISTYPED} ;dt`)
    inputEvent(field)
    pause()
    expect(host()).toBeNull()

    setValue(field, '')
    inputEvent(field)
    pause()
    setValue(field, MISTYPED)
    inputEvent(field)
    pause()
    expect(host()).not.toBeNull()
  })

  it('goes away when the user types on, clicks elsewhere, scrolls or leaves the field', () => {
    const field = typeInto('')
    const actions = [
      () => field.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true })),
      () => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })),
      () => window.dispatchEvent(new Event('scroll')),
      () => field.dispatchEvent(new FocusEvent('focusout', { bubbles: true })),
    ]
    for (const act of actions) {
      setValue(field, MISTYPED)
      inputEvent(field)
      pause()
      expect(host()).not.toBeNull()
      act()
      expect(host()).toBeNull()
    }
  })

  it('stays when its own buttons are pressed', () => {
    typeInto(MISTYPED)
    pause()
    host()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }))
    expect(host()).not.toBeNull()
  })
})

describe('typing hint — setting', () => {
  it('goes away and stays away once turned off in another page', () => {
    const field = typeInto(MISTYPED)
    pause()
    pushSettings({ ...ENABLED, typingHint: false } as Partial<Settings>)
    expect(host()).toBeNull()
    inputEvent(field)
    pause()
    expect(host()).toBeNull()
  })

  it('removes its listeners when stopped', () => {
    stop()
    typeInto(MISTYPED)
    pause()
    expect(host()).toBeNull()
  })
})
