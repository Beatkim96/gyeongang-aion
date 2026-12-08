// 11/16 기본 어둡게 / 밝게 확인 캡처 — PROBE=1 일 때만. 폰 홈을 기본(어둡게)·밝게 둘 다
import { test } from '@playwright/test'
import { login, registerDog, reset } from './helpers'
test.skip(process.env.PROBE !== '1', 'PROBE=1 일 때만')
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
test('테마 캡처', async ({ page }) => {
  await reset(); await login(page, 'theme@example.com', '진기'); await registerDog(page, '몽이')
  await page.locator('.jar').waitFor(); await page.waitForTimeout(1500)
  await page.screenshot({ path: '../docs/design/2026-11-11/mentor/theme_default.png' })
  await page.evaluate(() => localStorage.setItem('gyeongang-theme', 'light')); await page.reload(); await page.locator('.jar').waitFor(); await page.waitForTimeout(1500)  // 폰 홈엔 테마 버튼이 「내 정보」 안에 있다
  await page.screenshot({ path: '../docs/design/2026-11-11/mentor/theme_light.png' })
})
