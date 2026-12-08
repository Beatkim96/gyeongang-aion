// 2026-11-25 — 이름 중간 낱말로 제품 찾기(nameTokens) · 첫 기록 뒤 「알람 켤까요?」
// 🔴 에뮬레이터가 필요하다. 작성만 하고 돌리지 않았다 (다른 창과 포트가 겹쳐서)
import { expect, test, type Page } from '@playwright/test'
import { login, registerDog, reset, seedFood } from './helpers'

const JUDGE = /좋아요|많이 먹었|적게 먹었|살쪘|비만|추천|안전|괜찮아요|건강에 좋|더 먹이|덜 먹이/
const dogIdOf = (page: Page) => new URL(page.url()).searchParams.get('dog')!
// foodNameTokens('로얄캐닌 덴티 스몰', '로얄캐닌') 결과 그대로 (shared/foodKey.ts — e2e 는 @shared 를 못 읽어서 옮겨 적음)
const DENTI_TOKENS = ['로얄', '덴티', '스몰', '로얄캐', '덴티스', '로얄캐닌', '덴티스몰', '로얄캐닌덴', '로얄캐닌덴티', '로얄캐닌덴티스', '로얄캐닌덴티스몰']

test.beforeEach(async () => {
  await reset()
  // 브랜드를 앞에 붙인 공식 제품 — 「덴티」는 이름 중간 낱말
  await seedFood('official_dentie', { kind: 'treat', productName: '로얄캐닌 덴티 스몰', nameKey: '로얄캐닌덴티스몰', nameTokens: DENTI_TOKENS, brand: '로얄캐닌', kcalPerKg: 3200, toxic: false, createdBy: 'official' })
  // nameTokens 가 없는 옛 문서 — 앞부분 검색으로는 계속 찾힌다
  await seedFood('old-doc', { kind: 'feed', productName: '옛날 사료 어덜트', nameKey: '옛날사료어덜트', kcalPerKg: 3500, toxic: false, createdBy: 'seed' })
})

test('낱말 검색: 「덴티」로 브랜드가 앞에 붙은 제품이 찾히고, 옛 문서는 앞부분으로 찾힌다', async ({ page }) => {
  await login(page, 'word@example.com', '낱말'); await registerDog(page, '보리')
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.waitForURL(/records\/new/)
  await page.getByLabel(/제품 검색/).fill('덴티')
  await expect(page.getByRole('button', { name: '로얄캐닌 덴티 스몰', exact: true })).toBeVisible()
  await page.getByLabel(/제품 검색/).fill('로얄')
  await expect(page.getByRole('button', { name: '로얄캐닌 덴티 스몰', exact: true })).toHaveCount(1) // 두 갈래에서 다 나와도 한 번만
  await page.getByLabel(/제품 검색/).fill('옛날')
  await expect(page.getByRole('button', { name: '옛날 사료 어덜트', exact: true })).toBeVisible()
  await page.getByLabel(/제품 검색/).fill('어덜트') // 옛 문서는 중간 낱말로는 아직 안 찾힌다 (채우기 스크립트 전)
  await expect(page.getByText('검색 결과가 없어요.')).toBeVisible()
})

test('첫 기록 뒤 「알람 켤까요?」 — 설정으로 가면 그 강아지 알림이 펼쳐져 있다 · 두 번째 기록엔 안 나온다', async ({ page }) => {
  await login(page, 'prompt@example.com', '알람'); await registerDog(page, '보리')
  const dog = dogIdOf(page)
  await expect(page.getByRole('group', { name: '알람 제안' })).toHaveCount(0) // 기록 전엔 없다
  await addRecord(page)
  const prompt = page.getByRole('group', { name: '알람 제안' })
  await expect(prompt).toContainText('알람 켤까요?')
  await expect(prompt).toContainText('기록이 없을 때 정한 시각에 한 번 알려 드려요')
  expect(await prompt.innerText()).not.toMatch(JUDGE)
  await prompt.getByRole('button', { name: '알람 설정' }).click()
  await page.waitForURL(url => url.pathname === `/dogs/${dog}/alerts` && url.searchParams.get('open') === '1')
  const card = page.getByRole('group', { name: '기록 알림' })
  await expect(card.getByLabel('알림 시각 1')).toBeVisible() // 「기록 알림 설정」을 누르지 않아도 펼쳐져 있다
  // 홈으로 돌아가 한 번 더 기록 — 두 번째라 안 나온다
  await page.goto(`/today?dog=${dog}`)
  await addRecord(page)
  await expect(page.getByRole('group', { name: '알람 제안' })).toHaveCount(0)
})

test('「안 켤게요」 — 닫으면 사라지고, 새로고침해도 다시 안 묻는다', async ({ page }) => {
  await login(page, 'nope@example.com', '닫기'); await registerDog(page, '콩이')
  await addRecord(page)
  const prompt = page.getByRole('group', { name: '알람 제안' })
  await prompt.getByRole('button', { name: '안 켤게요' }).click()
  await expect(prompt).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: '알람 켤까요?' })).toHaveCount(0)
})

async function addRecord(page: Page) {
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.waitForURL(/records\/new/)
  await page.getByLabel(/제품 검색/).fill('옛날')
  await page.getByRole('button', { name: '옛날 사료 어덜트', exact: true }).click()
  await page.getByLabel(/준 양/).fill('50')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
}
