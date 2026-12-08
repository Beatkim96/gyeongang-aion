// 사료통 v3 떨어지는 연출 프레임 (11/6) — PROBE=1 일 때만
import { test } from '@playwright/test'
import { login, registerDog, reset, seedFood } from './helpers'
test.skip(process.env.PROBE !== '1', 'PROBE=1 일 때만')
test.use({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: 2 })
test('떨어지는 프레임', async ({ page }) => {
  await reset(); await seedFood('seed-a', { kind: 'feed', productName: '샘플 사료 어덜트', nameKey: '샘플사료어덜트', kcalPerKg: 3600, toxic: false, createdBy: 'seed' })
  await login(page, 'jar2@example.com', '진기'); await registerDog(page, '몽이')
  const dogId = new URL(page.url()).searchParams.get('dog')!
  await page.locator('.jar').waitFor()
  await page.goto(`/records/new?dog=${dogId}`)
  await page.getByLabel(/제품 검색/).fill('샘플'); await page.getByRole('button', { name: '샘플 사료 어덜트', exact: true }).click()
  await page.getByLabel(/준 양/).fill('90'); await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await page.locator('.jar-piece-drop').first().waitFor({ state: 'attached' })
  const t0 = Date.now()
  for (let i = 0; i < 4; i++) {
    const n = await page.evaluate(() => [...document.querySelectorAll('.jar-piece-drop')].filter(e => getComputedStyle(e).opacity !== '0').length)
    console.log(`t=${Date.now() - t0}ms visible drop pieces: ${n}`)
    await page.locator('.jar').screenshot({ path: `../docs/design/2026-11-05/qa2/_drop_${i}.png`, animations: 'allow' })
    await page.waitForTimeout(180)
  }
})
