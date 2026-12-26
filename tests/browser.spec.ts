import { test, expect } from '@playwright/test'
import { isolated, mock } from './fixture.ts'
import type { Outcome } from '../shared/cricket.ts'
let cleanup: () => Promise<void>, stop: () => Promise<void>, ball: (o: Outcome) => Promise<unknown>
test.beforeAll(async () => {
  cleanup = await isolated()
  const { start } = await import('../server/app.ts')
  const { advance } = await import('../server/game.ts')
  ball = (o) => advance('demo', true, o)
  stop = await start(3195, false, false, mock)
  for (const o of [4, 1, 'wide', 0, 'wicket', 6, 1, 2] as const) await ball(o)
})
test.afterAll(async () => {
  await stop?.()
  await cleanup?.()
})
for (const width of [360, 390])
  test('Mobile retry, accessible names and keyboard navigation ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 810 })
    await page.route('**/api/matches', (route) =>
      route.fulfill({ status: 503, json: { error: 'Unavailable' } }),
    )
    await page.goto('/')
    await expect(page.locator('.skeleton')).toBeVisible()
    await expect(page.getByRole('status')).toContainText('Reconnecting')
    await page.keyboard.press('Tab')
    const retry = page.getByRole('button', { name: 'Retry connection' })
    await expect(retry).toBeFocused()
    await expect(retry).toHaveCSS('outline-style', 'solid')
    await page.unroute('**/api/matches')
    await page.keyboard.press('Enter')
    await expect(page.locator('.preview')).toHaveText('Live')
    await expect(page.locator('.recent')).toContainText('first result')
    await expect(page.locator('.sr[aria-live="polite"]').first()).not.toBeEmpty()
    await expect(page.getByRole('textbox', { name: 'Question', exact: true })).toBeVisible()
    const nav = page.getByRole('navigation', { name: 'Match navigation' })
    const card = nav.getByRole('button', { name: 'Scorecard', exact: true })
    for (let i = 0; i < 120; i++) {
      await page.keyboard.press('Tab')
      if (await card.evaluate((el) => el === document.activeElement)) break
    }
    await expect(card).toBeFocused()
    await expect(card).toHaveCSS('outline-style', 'solid')
    await expect(card).toBeInViewport()
    await page.keyboard.press('Enter')
    const modal = page.getByRole('dialog')
    await expect(modal).toHaveAccessibleName(/scorecard/i)
    await expect(modal.getByRole('button', { name: 'Close', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(card).toBeFocused()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  })
for (const width of [320, 360, 375, 390, 414, 768, 1024, 1280, 1440, 1920])
  test('Layout, focus and keyboard ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 890 })
    await page.route('**/api/matches', async (route) => {
      await new Promise((r) => setTimeout(r, 500))
      await route.continue()
    })
    await page.goto('/')
    await expect(page.locator('.skeleton')).toBeVisible()
    await expect(page.locator('.score')).toHaveText('15/1')
    await expect(page.locator('.preview')).toHaveText('Live')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await expect(page.locator('.standings tbody tr')).toHaveCount(8)
    await expect(page.locator('.schedule .fixture-card')).toHaveCount(width <= 600 ? 2 : 3)
    await expect(page.locator('.recent')).toContainText('first result')
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: info.outputPath('viewport.png') })
    await page.locator('.clubs button').first().click()
    await expect(page.locator('.club-info li').nth(2)).toContainText('Ritik Raj')
    await expect(page.locator('.club-info li').nth(2)).toContainText('Captain')
    await expect(page.locator('.club-info .position')).toHaveCount(11)
    await page.screenshot({ path: info.outputPath('patna.png') })
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Next fixtures' }).click()
    await expect(page.locator('.schedule .fixture-card').first()).toContainText(
      width <= 600 ? 'Match 4' : 'Match 5',
    )
    await page.getByRole('button', { name: 'Previous fixtures' }).click()
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => document.activeElement?.tagName)).toEqual('BUTTON')
    await page.getByRole('button', { name: 'Scorecard', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('dialog')).toBeVisible()
    await expect(page.locator('dialog table')).toHaveCount(2)
    await expect(
      page.locator('.sc-player').filter({ hasText: 'Ritik Raj' }).getByLabel('Captain'),
    ).toBeVisible()
    await expect(
      page.locator('.sc-player').filter({ hasText: 'Ishan Shah' }).getByLabel('Wicketkeeper'),
    ).toBeVisible()
    await page.screenshot({ path: info.outputPath('score.png') })
    if (width <= 970) {
      await page.locator('.sc-jump').getByText('Bowling').click()
      await expect(page.locator('#bowling-stats')).toBeFocused()
      await expect(page.locator('#bowling-stats')).toBeInViewport()
      await page.screenshot({ path: info.outputPath('bowling.png') })
      await page.locator('.sc-jump').getByText('Batting').click()
      await expect(page.locator('#batting-stats')).toBeFocused()
    }
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog')).not.toBeVisible()
    await page.getByRole('button', { name: 'View ball by ball commentary' }).click()
    await expect(page.locator('.feed')).toBeFocused()
    await page.getByRole('button', { name: 'Previous over' }).click()
    await expect(page.locator('.delivery')).toHaveCount(7)
    await page.locator('.feed').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await page.locator('.feed').screenshot({ path: info.outputPath('feed.png') })
    await page.getByRole('button', { name: 'Points table' }).click()
    await expect(page.locator('.bpl-row')).toHaveCount(8)
    await expect(page.locator('.bpl-row').first()).toContainText('Patna Pirates')
    await page.screenshot({ path: info.outputPath('standings.png') })
    await expect(page.locator('.bpl-row .rank-pts')).toHaveText(Array(8).fill('0'))
    await expect(page.locator('.rank-form i')).toHaveCount(40)
    await page.locator('.bpl-tabs').getByText('Players').click()
    await expect(page.locator('.orange tbody tr').first()).toContainText('Ritik Raj')
    await expect(page.locator('.purple tbody tr').first()).toContainText('Arnav Ali')
    await page.screenshot({ path: info.outputPath('players.png') })
    await page.locator('.bpl-tabs').getByText('Points table').click()
    await page.locator('.bpl-row').first().click()
    await expect(page.locator('.club-info li')).toHaveCount(11)
    expect(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy()
    await page.screenshot({ path: info.outputPath('squad.png') })
    await page.getByRole('button', { name: 'Matches', exact: true }).click()
    await expect(page.locator('.bpl-match')).toHaveCount(1)
    await expect(page.locator('.knockouts li')).toHaveCount(4)
    await expect(page.locator('.knockouts li').nth(2)).toContainText('Semifinal loser')
    await expect(page.locator('.knockouts li').nth(2)).toContainText('Quarterfinal winner')
    await page.screenshot({ path: info.outputPath('playoffs.png') })
    await page.locator('dialog').getByRole('button', { name: 'Fan rankings' }).click()
    await expect(page.locator('dialog')).toContainText('Exact +10')
    await page.keyboard.press('Escape')
    await page.locator('.account').click()
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
    await page.getByRole('button', { name: 'Show password' }).click()
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text')
    await page.getByRole('button', { name: 'Create an account' }).click()
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password')
    await expect(page.getByLabel('Display name')).toBeVisible()
    expect(await page.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy()
    await page.screenshot({ path: info.outputPath('signup.png') })
  })
test('Two tabs, real socket cut, recap, historical score isolation, evidence and offline restart', async ({
  page,
  context,
}, info) => {
  const second = await context.newPage()
  await page.setViewportSize({ width: 390, height: 870 })
  for (const p of [page, second]) {
    await p.goto('/')
    await expect(p.locator('.preview')).toHaveText('Live')
  }
  await expect(page.locator('.recap')).toHaveCount(0)
  await page.locator('.preview').click()
  await page.getByText('Test reconnect').click()
  await expect(page.locator('.preview')).toHaveText('Test offline')
  await ball(4)
  await ball('wide')
  await ball('wicket')
  await expect(second.locator('.score')).toHaveText('20/2')
  await expect(page.locator('.score')).toHaveText('15/1')
  await page.getByText('Reconnect now').click()
  await expect(page.locator('.recap')).toContainText('15/1 → 20/2')
  await expect(page.locator('.recap')).toContainText('1 extra')
  await page.screenshot({ path: info.outputPath('recap.png') })
  await page.getByText('Replay 3 balls').click()
  await page.locator('.playrow button').first().click()
  await expect(page.locator('.board strong')).toHaveText('19/1')
  await ball(6)
  await expect(second.locator('.score')).toHaveText('26/2')
  await expect(page.locator('.board strong')).toHaveText('19/1')
  await page.getByText('Back to live').click()
  await expect(page.locator('.score')).toHaveText('26/2')
  await page.getByRole('button', { name: 'Ask', exact: true }).last().click()
  await page.locator('.question').click()
  await page.getByText(/Show \d+ ball/).click()
  await expect(page.locator('dialog .board')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByLabel('Question', { exact: true }).fill('Weather?')
  await page.locator('.ask .action').click()
  await expect(page.locator('.answer')).toContainText('weather')
  await second.close()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.score')).toHaveText('26/2')
  await expect(page.locator('.pause')).toContainText('Offline')
  await expect(page.locator('.picks button').first()).toBeDisabled()
  await page.getByRole('button', { name: 'Scorecard', exact: true }).click()
  await expect(page.locator('dialog')).toContainText('26/2')
  await page.keyboard.press('Escape')
  await ball(2)
  await ball(4)
  await context.setOffline(false)
  await expect(page.locator('.recap')).toContainText('26/2 → 32/2')
})
test('Fan avatars preview, cancel, save, reload and reset to initials', async ({ page }, info) => {
  await page.goto('/')
  const account = page.locator('.account')
  await account.click()
  await page.getByText('Create an account').click()
  await page.getByLabel('Display name').fill('Ritik Raj')
  await page.getByLabel('Email').fill('portrait@example.com')
  await page.getByLabel('Password').fill('test-password')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(account).toContainText('RR')
  await account.click()
  const edit = page.getByRole('button', { name: 'Edit profile' })
  const save = page.getByRole('button', { name: 'Save changes' })
  const preview = page.locator('.profile-monogram')
  await edit.click()
  const options = page.getByRole('group', { name: 'Choose your avatar' })
  await expect(options.getByRole('radio')).toHaveCount(17)
  const reset = options.getByRole('radio', { name: 'Use initials' })
  await expect(reset).toBeChecked()
  await reset.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('radio', { name: 'Bengal tiger' })).toBeChecked()
  await expect(preview.locator('[data-avatar="tiger"]')).toBeVisible()
  await expect(account).toContainText('RR')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(preview).toHaveText('RR')
  await edit.click()
  await expect(reset).toBeChecked()
  await page.getByLabel('BPL fan badge').selectOption('PTP')
  await page.getByLabel('RSC fan badge').selectOption('PBP')
  await page.getByRole('radio', { name: 'Bengal tiger' }).check()
  for (const width of [1280, 768, 390, 360, 320]) {
    await page.setViewportSize({ width, height: width > 500 ? 920 : 800 })
    const dialog = page.getByRole('dialog')
    await dialog.evaluate((el) => (el.scrollTop = 0))
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy()
    await dialog.screenshot({
      path: info.outputPath('avatar-' + width + '.png'),
      animations: 'disabled',
    })
  }
  await page.getByRole('radio', { name: 'Golden eagle' }).check()
  await save.click()
  await expect(account.locator('[data-avatar="eagle"]')).toBeVisible()
  await page.reload()
  await expect(account.locator('[data-avatar="eagle"]')).toBeVisible()
  await account.click()
  await edit.click()
  await expect(page.getByRole('radio', { name: 'Golden eagle' })).toBeChecked()
  await expect(page.getByLabel('BPL fan badge')).toHaveValue('PTP')
  await expect(page.getByLabel('RSC fan badge')).toHaveValue('PBP')
  await reset.check()
  await save.click()
  await expect(account).toContainText('RR')
})
test.describe('Uncached portrait', () => {
  test.use({ serviceWorkers: 'block' })
  test('Missing portrait asset keeps the account initials and selection accessible', async ({
    page,
  }) => {
    let failed = 0
    await page.route(/fan-avatars.*\.webp/, (route) => {
      failed++
      return route.abort()
    })
    await page.goto('/')
    const account = page.locator('.account')
    await account.click()
    await page.getByText('Create an account').click()
    await page.getByLabel('Display name').fill('Riya Das')
    await page.getByLabel('Email').fill('image-error@example.com')
    await page.getByLabel('Password').fill('test-password')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(account).toContainText('RD')
    await account.click()
    await page.getByRole('button', { name: 'Edit profile' }).click()
    await page.getByRole('radio', { name: 'Golden eagle' }).check()
    await expect(page.locator('.profile-monogram .fallback')).toHaveText('RD')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(account.locator('.fallback')).toHaveText('RD')
    expect(failed).toBeGreaterThan(0)
  })
})
test('Sign-up continues pick, first ball locks, next over settles, login and chat', async ({
  page,
}, info) => {
  await page.goto('/')
  await page.locator('.picks button').first().click()
  await page.getByText('Confirm pick').click()
  await page.getByText('Create an account').click()
  await page.getByLabel('Display name').fill('Viewer')
  await page.getByLabel('Email').fill('viewer@example.com')
  await page.getByLabel('Password').fill('test-password')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.locator('.tag')).toHaveText('PICKED')
  const { state } = await import('../server/db.ts')
  while ((await state('demo')).state.started) await ball(0)
  await ball('wide')
  await expect(page.locator('.result')).toContainText('locked')
  for (let i = 0; i < 6; i++) await ball(0)
  await expect(page.locator('.result')).toContainText('+10 pts')
  await expect(page.locator('.pick-stats dd')).toHaveText(['10', '1', '1'])
  const toast = page.locator('.win-notice')
  await expect(toast).toContainText('Exact prediction!')
  await expect(toast).toContainText('+10 points')
  await expect(toast).toContainText('+1 Krik token')
  await expect(page.locator('.token-count')).toHaveText('1')
  for (const width of [320, 360, 375, 390, 414, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(toast).toBeInViewport({ ratio: 1 })
    expect(await toast.evaluate((el) => el.clientWidth >= el.scrollWidth)).toBeTruthy()
    await toast.screenshot({ path: info.outputPath('win-' + width + '.png'), animations: 'disabled' })
  }
  await page.getByRole('button', { name: 'Dismiss reward' }).click()
  await expect(toast).toHaveCount(0)
  await page.locator('.pick-filter').getByText('This match').click()
  await expect(page.locator('.pick-log')).toContainText('Actual 1 run')
  for (const width of [320, 360, 375, 390, 414, 600, 768, 801, 930, 1000, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 875 })
    await page.evaluate(() => document.fonts.ready)
    await page.getByRole('button', { name: 'Predict an over' }).click()
    await expect(page.locator('.match-sides .crest')).toHaveCount(2)
    await expect(page.locator('.picks button').first()).toBeFocused()
    await expect(page.locator('.pick-action')).toBeInViewport({ ratio: 1 })
    const [hero, entry, history, upcoming, news] = await page
      .locator('.match-card,#pick,.pick-history,.schedule,#news')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()))
    expect(history.top).toBeGreaterThanOrEqual(entry.bottom)
    expect(upcoming.top).toBeGreaterThanOrEqual(history.bottom)
    expect(news.top).toBeGreaterThan(upcoming.top)
    if (width > 800) {
      expect(hero.top).toEqual(entry.top)
      expect(hero.right).toBeLessThanOrEqual(entry.left)
    } else expect(entry.top).toBeGreaterThanOrEqual(hero.bottom)
    await expect(page.locator('.live-total .score')).toBeInViewport({ ratio: 1 })
    expect(
      await page
        .locator(
          'html,.predict,.pick-entry,.pick-question,.pick-live,.picks,.pick-history,.pick-log,.pick-stats,.top',
        )
        .evaluateAll((els) =>
          els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className || 'html'),
        ),
      String(width),
    ).toEqual([])
    if ([320, 390, 801, 1440].includes(width))
      await page.screenshot({ path: info.outputPath('prediction-' + width + '.png') })
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await page.getByRole('button', { name: 'Predict an over' }).click()
  await expect(page.locator('.ticker')).toBeVisible()
  await expect(page.locator('.ticker')).toContainText(await page.locator('.score').innerText())
  await expect(page.locator('.pick-action')).toBeInViewport({ ratio: 1 })
  await page.setViewportSize({ width: 1440, height: 875 })
  for (let n = 0; n < 4; n++) {
    await page.locator('.picks button').nth(1).click()
    await page.getByText('Confirm pick').click()
    await expect(page.locator('.tag')).toHaveText('PICKED')
    for (let i = 0; i < 6; i++) await ball(0)
    await expect(page.locator('.pick-stats dd').first()).toHaveText(String(10 + (n + 1) * 3))
    await expect(toast).toContainText('+3 points')
    await expect(toast).not.toContainText('Krik token')
    await expect(page.locator('.token-count')).toHaveText('1')
    await page.getByRole('button', { name: 'Dismiss reward' }).click()
  }
  await page.locator('.pick-pages').getByText('Older').click()
  await expect(page.locator('.pick-log')).toContainText('+10 pts')
  await page.locator('.pick-pages').getByText('Newer').click()
  await expect(page.locator('.pick-log li')).toHaveCount(4)
  await page.locator('.account').click()
  await expect(page.locator('.wallet')).toContainText(/1\s*Krik token/)
  await expect(page.locator('.reward-list')).toContainText('+1')
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(page.locator('.token-count')).toHaveText('1')
  await expect(toast).toHaveCount(0)
  await page.locator('.account').click()
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await page.getByLabel('BPL fan badge').selectOption('PTP')
  await page.getByLabel('RSC fan badge').selectOption('PBP')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.locator('.fav-pair')).toContainText('Punjab Panthers')
  for (const width of [320, 360, 375, 390, 414, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 890 })
    expect(await page.locator('dialog').evaluate((d) => d.scrollWidth <= d.clientWidth)).toBeTruthy()
    await page.screenshot({ path: info.outputPath('wallet-' + width + '.png') })
  }
  await page.getByText('Sign out').click()
  await page.getByRole('button', { name: 'Fan chat' }).click()
  await page.getByLabel('Fan message').fill('Wonderful shot')
  await page.getByText('Send', { exact: true }).click()
  await page.getByLabel('Email').fill('viewer@example.com')
  await page.getByLabel('Password').fill('test-password')
  await page.locator('.login .action').click()
  await expect(page.locator('.chatmsg')).toContainText('Wonderful shot')
  await page.getByLabel('Fan message').fill('Lovely innings')
  await page.getByText('Send', { exact: true }).click()
  await expect(page.locator('.chatmsg')).toHaveCount(2)
  await expect(page.locator('.fan-scroll')).not.toContainText('Sending…')
})
test('Voice transcript stays editable and permission denial supports text', async ({ page }) => {
  await page.addInitScript(() => {
    let calls = 0
    Object.defineProperty(window, 'SpeechRecognition', {
      value: class {
        onresult!: (e: unknown) => void
        onend!: () => void
        onerror!: (e: unknown) => void
        start() {
          if (++calls === 1) {
            setTimeout(() => {
              this.onresult({ results: [[{ transcript: 'Who leads' }]] })
              this.onend()
            }, 900)
          } else this.onerror({ error: 'not-allowed' })
        }
        abort() {}
      },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Voice Ask' }).click()
  const glyph = page.locator('.glyph-voice')
  await expect(glyph.getByLabel('Question', { exact: true })).toHaveCount(1)
  await expect(glyph.getByRole('button', { name: 'Ask', exact: true })).toBeVisible()
  await expect(glyph.locator('.glyph-status')).toHaveAttribute('data-visible', 'true')
  await expect
    .poll(() =>
      glyph.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
        return pixels.some((value, index) => index % 4 === 3 && value > 0)
      }),
    )
    .toBe(true)
  await expect(page.getByLabel('Question')).toHaveValue('Who leads')
  await expect(glyph.getByText('Who', { exact: true })).toHaveCSS('opacity', '1')
  await page.getByLabel('Question').fill('Who leads this innings?')
  await page.locator('.ask .action').click()
  await expect(page.locator('.answer')).toContainText('Top scorer')
  await page.getByRole('button', { name: 'Voice Ask' }).click()
  await expect(page.getByRole('alert')).toContainText('Microphone denied')
})
test('Automatic ten second reconnect, no gap and a missed innings transition', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.preview')).toHaveText('Live')
  await page.locator('.preview').click()
  await page.getByText('Test reconnect').click()
  await page.getByText('Reconnect now').click()
  await expect(page.locator('.preview')).toHaveText('Live')
  await expect(page.locator('.recap')).toHaveCount(0)
  await page.locator('.preview').click()
  await page.getByText('Test reconnect').click()
  const { state } = await import('../server/db.ts')
  const before = (await state('demo')).state
  const { teamsFor, next } = await import('../shared/cricket.ts')
  while (!(await state('demo')).state.ended) await ball(0)
  const after = next((await state('demo')).state)
  await ball(1)
  await expect(page.locator('.preview')).toHaveText('Test offline')
  await expect(page.locator('.preview')).toHaveText('Live', { timeout: 13000 })
  await expect(page.locator('.recap p')).toHaveCount(2)
  await expect(page.locator('.recap')).toContainText(teamsFor(before.bpl)[before.innings - 1])
  await expect(page.locator('.recap')).toContainText(teamsFor(after.bpl)[after.innings - 1])
})

test('T20 innings navigation, compact over history and responsive figures', async ({ page }, info) => {
  const { state } = await import('../server/db.ts')
  if ((await state('demo')).state.innings === 1) {
    while (!(await state('demo')).state.ended) await ball(0)
    await ball(1)
  }
  await page.goto('/')
  await expect(page.locator('.preview')).toHaveText('Live')
  await expect(page.locator('.match-meta')).toContainText('T20')
  await expect(page.locator('.delivery')).toHaveCount(1)
  await page.getByRole('button', { name: 'Previous over' }).click()
  await expect(page.getByLabel('Commentary over').locator('option:checked')).toHaveText('1st · Over 20')
  await expect(page.locator('.delivery')).toHaveCount(6)
  await page.getByText('Latest over', { exact: true }).click()
  await expect(page.locator('.delivery')).toHaveCount(1)
  await page.locator('.match-actions button').first().click()
  await expect(page.locator('.sc-summary h3')).toHaveText('2nd innings')
  await page.locator('.sc-sides button').first().click()
  await expect(page.locator('.sc-summary h3')).toHaveText('1st innings')
  await expect(page.locator('.sc-bowling tbody tr')).toHaveCount(5)
  await expect(page.locator('.sc-bars i')).toHaveCount(20)
  await expect(page.locator('.sc-sides button').first()).toContainText('20.0 / 20 ov')
  for (const width of [320, 360, 375, 390, 414, 620, 768, 971, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    await page.evaluate(() => document.fonts.ready)
    expect(
      await page
        .locator('dialog,.sc-panel,.sc-sides,.sc-bars,.over-picker,.feed')
        .evaluateAll((els) =>
          els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className),
        ),
      String(width),
    ).toEqual([])
    if (width === 390 || width === 1440)
      await page.screenshot({ path: info.outputPath('score-' + width + '.png') })
  }
})

test('Populated BPL standings and live season restart across viewport sizes', async ({
  page,
}, info) => {
  const { state } = await import('../server/db.ts')
  const { restartBpl } = await import('../server/game.ts')
  const { league } = await import('../server/league.ts')
  const { simulate } = await import('../shared/cricket.ts')
  for (let i = 0; i < 6; i++) {
    let current = await state('demo')
    do {
      await ball(simulate(current.seq + 1, 719, current.state))
      current = await state('demo')
    } while (!current.state.result)
  }
  const stats = await league()
  expect(stats.completed).toBe(6)
  await page.goto('/')
  await expect(page.locator('.preview')).toHaveText('Live')
  await page.locator('.table-link').click()
  await expect(page.locator('.rank-hero')).toContainText('6 matches completed')
  await expect(page.locator('.rank-form i[data-outcome]')).toHaveCount(12)
  await expect(page.locator('.top-club .rank-name')).toContainText(stats.table[0].name)
  await expect(page.locator('.top-club .rank-rate')).toContainText(stats.table[0].nrr!.toFixed(3))
  await page.evaluate(() => document.fonts.ready)
  for (const width of [
    320, 360, 371, 375, 390, 414, 600, 655, 656, 750, 768, 900, 901, 1024, 1121, 1280, 1440, 1920,
  ]) {
    await page.setViewportSize({ width, height: 1000 })
    expect(
      await page
        .locator('dialog,.rank-block,.bpl-row,.rank-hero,.rank-form,.rank-side,.rank-name')
        .evaluateAll((els) =>
          els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className),
        ),
      String(width),
    ).toEqual([])
    if (width === 390 || width === 1440)
      await page.screenshot({ path: info.outputPath('populated-' + width + '.png') })
  }
  await page.locator('.purple .rank-title button').click()
  await expect(page.locator('.rank-players section').first()).toHaveClass(/purple/)
  await page.locator('.bpl-tabs').getByText('Points table').click()
  await restartBpl(stats.startCycle)
  await expect(page.locator('.rank-hero')).toContainText('Opening match')
  await expect(page.locator('.bpl-row .rank-pts')).toHaveText(Array(8).fill('0'))
  await expect(page.locator('.rank-form i[data-outcome]')).toHaveCount(0)
  await expect(page.locator('.rank-fixture')).toContainText('PTP vs PPK')
  await expect(page.locator('.recent .fixture-card')).toHaveCount(0)
})

test('Fan room shares live scores, badges and reactions across tabs', async ({
  page,
  context,
}, info) => {
  const guest = await context.newPage()
  for (const tab of [page, guest]) {
    await tab.goto('/')
    await expect(tab.locator('.preview')).toHaveText('Live')
    await tab.getByRole('button', { name: 'Fan chat', exact: true }).click()
    await expect(tab.locator('.fan-score .crest')).toHaveCount(2)
    await expect(tab.locator('.fan-cheers button')).toHaveCount(6)
  }
  await page.locator('.fan-badge').click()
  await expect(page.locator('.fan-clubs button')).toHaveCount(8)
  await page.locator('.fan-clubs').getByRole('button', { name: 'Patna Pirates' }).click()
  await page.getByText('Create an account').click()
  await page.getByLabel('Display name').fill('BPL Supporter')
  await page.getByLabel('Email').fill('supporter@example.com')
  await page.getByLabel('Password').fill('test-password')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.locator('.fan-badge')).toContainText('PTP fan')
  const previous = await page.locator('.fan-total b').innerText()
  await ball(4)
  await expect(page.locator('.fan-total b')).not.toHaveText(previous)
  await expect(guest.locator('.fan-total b')).toHaveText(await page.locator('.fan-total b').innerText())
  await page.getByLabel('Fan message').fill('Great boundary!')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  const msg = page.locator('.chatmsg').filter({ hasText: 'Great boundary!' })
  const received = guest.locator('.chatmsg').filter({ hasText: 'Great boundary!' })
  await expect(received.locator('.fan-tag')).toHaveText('PTP fan')
  const fire = page.locator('.fan-cheers button').first()
  await fire.click()
  await expect(fire).toHaveAttribute('aria-pressed', 'true')
  await expect(guest.locator('.fan-cheers button').first()).toHaveAccessibleName('Fire, 1')
  await msg.locator('.fan-add').click()
  await msg.getByRole('button', { name: 'Applause, 0' }).click()
  await expect(received.getByRole('button', { name: 'Applause, 1' })).toBeVisible()
  await page.reload()
  await expect(page.locator('.preview')).toHaveText('Live')
  await page.getByRole('button', { name: 'Fan chat', exact: true }).click()
  await expect(page.locator('.fan-badge')).toContainText('PTP fan')
  await expect(fire).toHaveAttribute('aria-pressed', 'true')
  const clap = msg.getByRole('button', { name: 'Applause, 1' })
  await expect(clap).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [768, 1024],
    [667, 375],
    [320, 568],
    [360, 740],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.getByLabel('Fan message')).toBeInViewport()
    await page.screenshot({ path: info.outputPath('chat-' + width + '.png') })
    await page.locator('.fan-badge').click()
    await expect(page.locator('.fan-clubs button')).toHaveCount(8)
    expect(
      await page
        .locator(
          '.fan-dialog,.fan-thread,.fan-live,.fan-scroll,.fan-compose,.fan-clubs,.fan-select,.fan-body',
        )
        .evaluateAll((els) =>
          els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className),
        ),
      String(width),
    ).toEqual([])
    if (width === 390) await page.screenshot({ path: info.outputPath('badges.png') })
    await page.keyboard.press('Escape')
    await expect(page.locator('.fan-select')).toBeHidden()
    await expect(page.locator('.fan-dialog')).toBeVisible()
  }
  await clap.click()
  await expect(received.getByRole('button', { name: /Applause/ })).toHaveCount(0)
  await fire.click()
  await expect(guest.locator('.fan-cheers button').first()).toHaveAccessibleName('Fire, 0')
  await guest.setViewportSize({ width: 360, height: 640 })
  const history = guest.locator('.fan-scroll')
  for (let n = 1; n <= 3; n++) {
    await page.getByLabel('Fan message').fill('Cheering for Patna ' + n + '! ' + 'A'.repeat(225))
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(history).toContainText('Cheering for Patna ' + n)
  }
  await expect.poll(() => history.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  await history.evaluate((el) => (el.scrollTop = 0))
  await page.getByLabel('Fan message').fill('What a shot!')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(guest.locator('.fan-unread')).toBeVisible()
  expect(await history.evaluate((el) => el.scrollTop)).toBe(0)
  await guest.locator('.fan-unread').click()
  await expect(guest.getByText('What a shot!')).toBeInViewport()
})

test('BPL Ask insights, history, pinned evidence and account isolation', async ({ page }, info) => {
  await page.goto('/#ask')
  await expect(page.locator('.preview')).toHaveText('Live')
  await expect(page.locator('#ask')).toBeInViewport()
  await page.locator('.ask-nav').click()
  const ask = page.locator('#ask')
  await expect(page.locator('footer img[src^="/bpl/"]')).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(/simulated/i)
  await expect(ask.locator('.crest')).toHaveCount(2)
  await expect(ask.locator('.ai-prompts button')).toHaveCount(4)
  await ask.getByText('More stats').click()
  await expect(ask.getByText('Who hit the most sixes?')).toBeVisible()
  await expect(ask.getByText('Who hit the most fours?')).toBeVisible()
  await expect(ask.getByText('Who is on strike?')).toBeVisible()
  await expect(ask.getByText('Who has the best economy?')).toBeVisible()
  await expect(ask).not.toContainText(/Gemini|Groq/)
  await ask.getByText('How many dot balls?').click()
  await expect(ask.locator('.answer')).toContainText('dot balls')
  await ask.getByText('Match basics').click()
  const score = ask.locator('.ai-total strong')
  const before = await score.textContent()
  await ball(4)
  await expect(score).not.toHaveText(before!)
  await ask.getByText('Current partnership?').click()
  await expect(ask.locator('.answer')).toContainText('have added')
  const original = await ask.locator('.answer p').innerText()
  await ball(2)
  await page.evaluate(() => document.fonts.ready)
  for (const width of [
    320, 360, 375, 390, 414, 430, 760, 761, 768, 800, 930, 981, 1011, 1024, 1101, 1120, 1280, 1440,
    1920,
  ]) {
    await page.setViewportSize({ width, height: 900 })
    await ask.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }))
    expect(
      await page
        .locator(
          'html,.top,#ask,.ai-match,.ai-insights,.ai-body,.ai-prompts,.answer,.composer,.ai-head',
        )
        .evaluateAll((els) =>
          els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className || 'html'),
        ),
      String(width),
    ).toEqual([])
    if ([320, 390, 761, 1440].includes(width))
      await page.screenshot({ path: info.outputPath('ask-' + width + '.png') })
  }
  await page.reload()
  await expect(page.locator('.preview')).toHaveText('Live')
  await ask.getByText('History', { exact: true }).click()
  await ask.locator('.ai-history li button').first().click()
  await expect(ask.locator('.answer p')).toHaveText(original)
  await ask.getByText('Ask again').click()
  await expect(ask.locator('.answer p')).not.toHaveText(original)
  await page.locator('.account').click()
  await page.getByText('Create an account').click()
  await page.getByLabel('Display name').fill('Match Analyst')
  await page.getByLabel('Email').fill('match-analyst@example.com')
  await page.getByLabel('Password').fill('test-password')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(ask).toContainText('Saved to account')
  await ask.getByText('History', { exact: true }).click()
  await expect(ask.locator('.ai-empty')).toBeVisible()
  await ask.getByText('Back', { exact: true }).click()
  await ask.locator('.question').click()
  await expect(ask.locator('.answer')).toBeVisible()
  await page.getByLabel('Question', { exact: true }).fill('What is the run rate?')
  await ask.locator('.action').click()
  await expect(ask.locator('.answer')).toContainText('runs per over')
  const { league } = await import('../server/league.ts')
  const { restartBpl } = await import('../server/game.ts')
  await restartBpl((await league()).startCycle)
  await page.reload()
  await expect(page.locator('.preview')).toHaveText('Live')
  await ask.getByText('History', { exact: true }).click()
  await expect(ask.locator('.ai-history li')).toHaveCount(2)
  await ask.screenshot({ path: info.outputPath('history.png') })
  await ask.locator('.ai-history li button').first().click()
  await ask.getByText(/Show \d+ ball/).click()
  await expect(page.locator('dialog .board')).toBeVisible()
  await page.keyboard.press('Escape')
  await ask.getByText('History', { exact: true }).click()
  await ask.getByText('Clear history').click()
  await ask.getByText('Cancel').click()
  await expect(ask.locator('.ai-history li')).toHaveCount(2)
  await ask.getByText('Clear history').click()
  await ask.getByText('Clear all', { exact: true }).click()
  await expect(ask.locator('.ai-empty')).toBeVisible()
  await page.reload()
  await expect(page.locator('.preview')).toHaveText('Live')
  await ask.getByText('History', { exact: true }).click()
  await expect(ask.locator('.ai-empty')).toBeVisible()
})

test('Six question picks settle together and update the wallet once', async ({ page }, info) => {
  const { state } = await import('../server/db.ts')
  while ((await state('demo')).state.started) await ball(0)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  const choices = page.locator('.picks button')
  for (const [i, option] of [2, 2, 1, 1, 1, 1].entries()) {
    if (i) await page.getByRole('button', { name: 'Next question' }).click()
    await choices.nth(option).click()
    await page.getByText('Confirm pick').click()
    if (!i) {
      await page.getByText('Create an account').click()
      await page.getByLabel('Display name').fill('Super fan')
      await page.getByLabel('Email').fill('multi@example.com')
      await page.getByLabel('Password').fill('test-password')
      await page.getByRole('button', { name: 'Create account' }).click()
    }
    await expect(page.locator('.pick-action strong')).toHaveText('Saved ' + (i + 1) + '/6')
  }
  await page.locator('#pick').screenshot({ path: info.outputPath('saved.png') })
  await page.reload()
  await expect(page.locator('.pick-types [data-done=true]')).toHaveCount(6)
  for (const v of ['wide', 4, 6, 0, 'wicket', 1, 0] as const) await ball(v)
  await expect(page.locator('.token-count')).toHaveText('6')
  await expect(page.locator('.win-notice')).toContainText('+10 points')
  await expect(page.locator('.win-notice')).toContainText('+50 XP')
  await expect(page.locator('.win-notice')).toContainText('6 Krik tokens')
  await expect(page.locator('.pick-stats dd')).toHaveText(['10', '6', '6'])
  await page.reload()
  await expect(page.locator('.token-count')).toHaveText('6')
  await expect(page.locator('.win-notice')).toHaveCount(0)
})
