import { expect, type Page, request } from '@playwright/test'

const PROJECT = 'gyeongang-164e8'
const FS = `http://127.0.0.1:8085`
const AUTH = `http://127.0.0.1:9099`
const OWNER = { Authorization: 'Bearer owner' } // 에뮬레이터에서 규칙을 건너뛰는 관리자 표시

/** 에뮬레이터의 DB 와 계정을 비운다 */
export async function reset() {
  const api = await request.newContext()
  await api.delete(`${FS}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`)
  await api.delete(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`)
  await api.dispose()
}

type Value = string | number | boolean | null | string[]
const wrap = (v: Value): Record<string, unknown> =>
  v === null ? { nullValue: null }
  : Array.isArray(v) ? { arrayValue: { values: v.map(x => ({ stringValue: x })) } } // nameTokens 같은 문자열 목록 (2026-11-25)
  : typeof v === 'boolean' ? { booleanValue: v }
  : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
  : { stringValue: v }

/** foods 에 시험용 제품을 넣는다 (규칙을 건너뜀) */
export async function seedFood(id: string, fields: Record<string, Value>) {
  const api = await request.newContext()
  const res = await api.patch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/foods/${id}`, {
    headers: OWNER,
    data: { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, wrap(v)])) },
  })
  expect(res.ok()).toBeTruthy()
  await api.dispose()
}

/** Auth 에뮬레이터의 가짜 Google 로그인 창으로 로그인한다 */
export async function login(page: Page, email: string, name: string) {
  await page.goto('/login')
  await page.getByRole('checkbox', { name: '만 14세 이상이에요' }).check() // 체크해야 단추가 눌린다 (11/29)
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: /Google/ }).click(),
  ])
  // 가짜 로그인 창은 스크립트가 붙기 전에 누르면 반응이 없어서, 입력칸이 보일 때까지 다시 누른다
  await expect(async () => {
    const emailBox = popup.locator('#email-input')
    if (!(await emailBox.isVisible())) await popup.getByText('Add new account').click({ timeout: 2000 })
    await expect(emailBox).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 20_000 })
  await popup.locator('#email-input').fill(email)
  await popup.locator('#display-name-input').fill(name)
  await popup.locator('#sign-in').click()
  await page.waitForURL(/\/(today|dogs\/new)/)
}

export async function registerDog(page: Page, name: string) {
  await page.waitForURL(/\/dogs\/new/)
  await page.locator('input[name=name]').fill(name)
  await page.locator('input[name=weightKg]').fill('8')
  await page.locator('input[name=birthYm]').fill('2021-03')
  await page.locator('input[name=neutered]').check()
  await page.locator('input[name=walkMinPerDay]').fill('60') // 60분 이상 = 계수 1.6 → 8kg 은 533 kcal
  await page.getByRole('button', { name: /등록/ }).click()
  await page.waitForURL(/\/today/)
}

/** 폰에서 화면이 옆으로 밀리지 않는지 */
export async function noSideScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(over, '가로 스크롤이 생겼다').toBeLessThanOrEqual(1)
}

/** 도움말을 열고 접힌 질문을 다 편다 (12/4 — 질문이 기본으로 접힌다. 답 안의 사진 · 링크를 보는 시험용) */
export async function openHelp(page: Page): Promise<void> {
  await page.goto('/help')
  await page.getByRole('heading', { level: 1, name: '도움말' }).waitFor()
  await page.evaluate(() => document.querySelectorAll<HTMLDetailsElement>('details.qa').forEach(d => { d.open = true }))
}
