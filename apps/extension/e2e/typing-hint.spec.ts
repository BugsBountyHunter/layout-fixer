import type { Page } from '@playwright/test'
import { expect, registeredScripts, test } from './fixtures'

const HINT = '#layout-fixer-typing-hint .hint'
const APPLY = '#layout-fixer-typing-hint button.apply'

async function type(page: Page, selector: string, text: string): Promise<void> {
  await page.locator(selector).click()
  await page.keyboard.type(text)
}

test.describe('typing hint', () => {
  test('is off by default', async ({ openFixture }) => {
    const page = await openFixture('<input id="field">')
    await type(page, '#field', 'hgsghl ugd;l')
    await page.waitForTimeout(900)
    await expect(page.locator(HINT)).toHaveCount(0)
  })

  test('turns on and off in settings without affecting the selection button', async ({
    context,
    extensionId,
    serviceWorker,
  }) => {
    const page = context.pages()[0] ?? (await context.newPage())
    await page.goto(`chrome-extension://${extensionId}/src/options/index.html`)
    const hint = page.getByRole('switch', { name: /Offer a fix while I type/ })
    const button = page.getByRole('switch', { name: /Show a button when I select text/ })
    await hint.check()
    await expect(hint).toBeChecked()
    await expect.poll(() => registeredScripts(serviceWorker)).toBe(1)

    await button.check()
    await expect(button).toBeChecked()
    await hint.uncheck()
    await expect(hint).not.toBeChecked()
    await expect(button).toBeChecked()
    expect(await registeredScripts(serviceWorker)).toBe(1)

    await button.uncheck()
    await expect.poll(() => registeredScripts(serviceWorker)).toBe(0)
  })

  test('fixes only the mistyped words of a text box, keeps typing there, and can be undone', async ({
    openFixture,
    enableTypingHint,
  }) => {
    await enableTypingHint()
    const page = await openFixture('<input id="field">')
    const field = page.locator('#field')
    await type(page, '#field', 'meeting at 5 hgsghl ugd;l')
    await expect(page.locator(APPLY)).toContainText('السلام عليكم')
    await expect(field).toHaveValue('meeting at 5 hgsghl ugd;l')

    await page.locator(APPLY).click()
    await expect(field).toHaveValue('meeting at 5 السلام عليكم')
    await expect(field).toBeFocused()
    await expect(page.locator(HINT)).toHaveCount(0)

    await page.keyboard.press('ControlOrMeta+Z')
    await expect(field).toHaveValue('meeting at 5 hgsghl ugd;l')
    await page.keyboard.press('End')
    await page.keyboard.type('!')
    await expect(field).toHaveValue('meeting at 5 hgsghl ugd;l!')
  })

  test('fixes a rich editor', async ({ openFixture, enableTypingHint }) => {
    await enableTypingHint()
    const page = await openFixture('<div id="editor" contenteditable="true" style="min-height: 40px"></div>')
    await type(page, '#editor', 'hello hgsghl ugd;l')
    await page.locator(APPLY).click()
    await expect(page.locator('#editor')).toHaveText('hello السلام عليكم')
  })

  test('offers English for words typed on the Arabic layout', async ({ openFixture, enableTypingHint }) => {
    await enableTypingHint()
    const page = await openFixture('<textarea id="field"></textarea>')
    await type(page, '#field', 'اثممخ صخقمي')
    await expect(page.locator(APPLY)).toContainText('hello world')
  })

  test('goes away with Escape and stays inside the window', async ({ openFixture, enableTypingHint }) => {
    await enableTypingHint()
    const page = await openFixture('<input id="field" style="position: fixed; bottom: 0; right: 0; width: 80px">')
    await type(page, '#field', 'hgsghl ugd;l')
    await expect(page.locator(HINT)).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')
    await expect(page.locator(HINT)).toHaveCount(0)
    await page.keyboard.type(' ;dt')
    await page.waitForTimeout(900)
    await expect(page.locator(HINT)).toHaveCount(0)
  })

  test('never appears for passwords or one-time codes', async ({ openFixture, enableTypingHint }) => {
    await enableTypingHint()
    const page = await openFixture('<input id="secret" type="password"><input id="code" autocomplete="one-time-code">')
    for (const field of ['#secret', '#code']) {
      await type(page, field, 'hgsghl ugd;l')
      await page.waitForTimeout(900)
      await expect(page.locator(HINT)).toHaveCount(0)
    }
  })
})
