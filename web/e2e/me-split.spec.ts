// 2026-12-08 「내 정보」 다시 짬 — 계정 · 기기 설정만 남기고, 강아지별 것(가족 · 기록 알림)은 건강 화면의 그 강아지 쪽으로.
import { expect, test } from '@playwright/test'
import { login, noSideScroll, openHelp, registerDog, reset } from './helpers'

test.beforeEach(async () => { await reset() })

test('내 정보에는 계정 설정만 · 강아지별 가족 · 알림은 건강 화면에서 들어간다 · 예전 알림 주소는 넘어간다', async ({ page }) => {
  await login(page, 'split@example.com', '보호자'); await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  await page.goto('/me')
  const main = page.locator('main')
  await expect(main.getByRole('group', { name: '가족 알림' })).toBeVisible()
  // 초대 코드 상자 · 합류 칸 · 기록 알림 카드는 더는 여기 없다
  await expect(main.locator('.code-box')).toHaveCount(0)
  await expect(main.getByRole('group', { name: '기록 알림' })).toHaveCount(0)
  await expect(main.getByRole('button', { name: '가족으로 합류' })).toHaveCount(0)
  // 탈퇴는 내 정보에 없다 — 도움말의 「내 정보를 지우려면?」에서 들어간다 (2026-12-08)
  await expect(main.getByRole('button', { name: '계정 삭제(탈퇴)' })).toHaveCount(0)
  await expect(main).not.toContainText('계정 삭제')
  await noSideScroll(page)
  await page.goto('/help')
  await openHelp(page)
  await page.getByRole('link', { name: '계정 삭제(탈퇴) 화면 열기' }).click()
  await page.waitForURL(/\/me\/delete$/)
  const del = page.getByRole('group', { name: '계정 삭제' })
  await del.getByRole('button', { name: '계정 삭제(탈퇴)' }).click()
  await expect(del).toContainText('되돌릴 수 없어요')
  await noSideScroll(page)
  await page.goto('/me')
  // 내 정보의 강아지 줄 → 그 강아지의 가족 화면
  await main.getByRole('link', { name: '보리 가족' }).click()
  await page.waitForURL(new RegExp(`/dogs/${dog}/family$`))
  await expect(page.getByRole('button', { name: '보리 초대 코드 만들기' })).toBeVisible()
  await expect(page.locator('main')).toContainText('아직 함께하는 가족이 없어요')
  await noSideScroll(page)
  // 건강 화면의 칸 두 개
  await page.getByRole('link', { name: '건강으로', exact: true }).click()
  await page.waitForURL(new RegExp(`/dogs\\?dog=${dog}`))
  const tiles = page.getByRole('navigation', { name: '보리 건강 기록' })
  await expect(tiles.getByRole('link', { name: '가족' })).toHaveAttribute('href', `/dogs/${dog}/family`)
  await tiles.getByRole('link', { name: '알림' }).click()
  await page.waitForURL(new RegExp(`/dogs/${dog}/alerts$`))
  await expect(page.getByRole('group', { name: '가족 알림' })).toBeVisible()
  await expect(page.getByRole('group', { name: '기록 알림' }).getByRole('button', { name: '기록 알림 설정' })).toBeVisible()
  await noSideScroll(page)
  // 예전 주소 /me?reminder=<dog> → 알림 화면, 시각 고르기를 펼친 채
  await page.goto(`/me?reminder=${dog}`)
  await page.waitForURL(url => url.pathname === `/dogs/${dog}/alerts` && url.searchParams.get('open') === '1')
  await expect(page.getByRole('group', { name: '기록 알림' }).getByLabel('알림 시각 1')).toBeVisible()
})

test('강아지 등록 화면: 초대 코드 칸은 눌러야 열리고, 등록 단추는 그대로 하나', async ({ page }) => {
  await login(page, 'join@example.com', '가족'); await page.waitForURL(/\/dogs\/new/)
  const join = page.getByRole('group', { name: '초대 코드로 합류' })
  await expect(join).toContainText('가족에게 초대 코드를 받았다면')
  await expect(page.locator('button[type=submit]')).toHaveCount(1) // 닫혀 있을 땐 등록 단추만
  await join.getByRole('button', { name: '초대 코드 넣기' }).click()
  const form = page.getByRole('form', { name: '초대 코드로 합류' })
  await form.getByLabel('초대 코드', { exact: true }).fill('ab12')
  await form.getByRole('button', { name: '가족으로 합류' }).click()
  await expect(form.getByLabel('초대 코드', { exact: true })).toHaveValue('AB12') // 대문자로 바뀌고, 6자리가 아니라 보내지 않는다
  await expect(page).toHaveURL(/\/dogs\/new/)
  await noSideScroll(page)
})
