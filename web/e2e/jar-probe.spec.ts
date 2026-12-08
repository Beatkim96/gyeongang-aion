// 사료통 v3 눈 검사 (11/6) — PROBE=1 일 때만. 비율별(0 · 21 · 60 · 100+%) 홈 사료통 카드를 찍고, 기록 직후 떨어지는 중간 프레임도 한 장.
import { test } from '@playwright/test'
import { login, registerDog, reset, seedFood } from './helpers'
test.skip(process.env.PROBE !== '1', 'PROBE=1 일 때만')
test.use({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: 2 })
test('사료통 비율별', async ({ page }) => {
  test.setTimeout(180_000)
  await reset()
  await seedFood('seed-a', { kind: 'feed', productName: '샘플 사료 어덜트', nameKey: '샘플사료어덜트', kcalPerKg: 3600, toxic: false, createdBy: 'seed' })
  await login(page, 'jar@example.com', '진기'); await registerDog(page, '몽이')
  const dogId = new URL(page.url()).searchParams.get('dog')!
  const shot = async (name: string) => { await page.locator('.jar-scene').screenshot({ path: `../docs/design/2026-11-05/qa2/_jar_${name}.png` }) }
  await page.locator('.jar').waitFor(); await page.waitForTimeout(800); await shot('000')
  const record = async (g: string) => {
    await page.goto(`/records/new?dog=${dogId}`)
    await page.getByLabel(/제품 검색/).fill('샘플'); await page.getByRole('button', { name: '샘플 사료 어덜트', exact: true }).click()
    await page.getByLabel(/준 양/).fill(g); await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
    await page.locator('.jar').waitFor()
  }
  // 권장 533 kcal 안팎(8kg 성견) → 3600 kcal/kg: 31 g ≈ 112 kcal ≈ 21%
  await record('31'); await page.waitForTimeout(350); await shot('021_mid'); await page.waitForTimeout(2500); await shot('021')
  await record('58'); await page.waitForTimeout(2800); await shot('060')
  await record('70'); await page.waitForTimeout(2800); await shot('110')
  await record('50'); await page.waitForTimeout(2800); await shot('141')  // 121%~ 구간 (누운 비숑 · 진보라)
})
