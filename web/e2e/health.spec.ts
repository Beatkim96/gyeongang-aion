// 2026-11-26 건강 정보 묶음 (A8) — /health: 시기별 안내 · 영양제 성분 · 동물병원 찾기. 폰 · PC 둘 다 (playwright 프로젝트)
// 2026-12-02 시기별 · 영양제 공개(reviewed: true) — 내용이 보이고 「출처 확인 중」은 없다. 병원 찾기는 원래 검수 없이 보인다
import { expect, test } from '@playwright/test'
import { login, noSideScroll, openHelp, registerDog, reset } from './helpers'

const JUDGE = /좋아요|좋아져|효과|예방(?!접종)|비만|과체중|의심|추천|안전해요|괜찮아요|\d\s*mg/
const kakao = (q: string) => `https://map.kakao.com/?q=${encodeURIComponent(q)}`

test.beforeEach(async () => { await reset() })

test('건강 정보: 강아지 정보 → 월령 칸 링크 · 시기별 · 영양제 내용 · 조건별 병원 찾기 · 전화 체크리스트', async ({ page }) => {
  await login(page, 'health@example.com', '건강'); await registerDog(page, '보리') // 2021-03 생 → 4살 넘음 → 「성견」 칸
  const dogId = new URL(page.url()).searchParams.get('dog') ?? ''
  // 홈에는 새 입구를 만들지 않는다 (숫자 하나 집중)
  await expect(page.getByRole('link', { name: '시기별 건강 정보' })).toHaveCount(0)

  await page.goto('/dogs')
  const link = page.getByRole('link', { name: '시기별 건강 정보' })
  await expect(link).toHaveAttribute('href', `/health?dog=${dogId}#stage-adult`)
  await link.click()
  await page.waitForURL(/\/health\?dog=.*#stage-adult$/)
  const main = page.locator('main')
  await expect(page.getByRole('heading', { level: 1, name: '건강 정보' })).toBeVisible()
  // 검수 끝난 내용이 보인다 (12/2 공개)
  await expect(main).not.toContainText('출처 확인 중')
  await expect(main).toContainText('생후 3개월까지')
  // 그 강아지 월령 칸(성견)으로 옮겨 주고, 그 칸만 펼쳐 둔다 (12/4 — 나머지는 접힘)
  const adult = page.locator('#stage-adult')
  await expect(page.getByRole('heading', { level: 3, name: '성견', exact: true })).toBeInViewport()
  await expect(adult).toHaveAttribute('open', '')
  await expect(page.locator('#stage-senior')).not.toHaveAttribute('open', '')
  // 출처는 빠지지 않고 「출처 보기」에 접혀 있다
  await expect(adult.getByRole('link', { name: /AAHA/ }).first()).toBeHidden()
  await adult.getByText('출처 보기').click()
  await expect(adult.getByRole('link', { name: /AAHA/ }).first()).toBeVisible()
  await expect(main).toContainText('우리 강아지에게 맞는 일정은 동물병원과 정해 주세요')
  const tabs = page.getByRole('navigation', { name: '건강 정보 바로가기' })
  // 한 번에 한 칸 — 영양제 성분
  await tabs.getByRole('link', { name: '영양제 성분' }).click()
  await expect(page.getByRole('heading', { level: 2, name: '영양제 성분' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: '시기별 안내' })).toHaveCount(0)
  await expect(main).toContainText('글루코사민')
  await expect(main).toContainText('특정 영양제를 골라 드리지 않고')
  await expect(main).not.toContainText(JUDGE)
  await tabs.getByRole('link', { name: '동물병원 찾기' }).click()

  // 동물병원 찾기 — 조건 · 진료 분야 검색 링크(새 탭), 특정 병원 아님
  const cond = page.locator('[aria-label="조건으로 동물병원 찾기"]')
  await expect(cond.getByRole('link', { name: '24시 동물병원 찾기' })).toHaveAttribute('href', kakao('24시 동물병원'))
  const inpatient = cond.getByRole('link', { name: '입원 되는 동물병원 찾기' })
  await expect(inpatient).toHaveAttribute('href', kakao('동물병원 입원'))
  await expect(inpatient).toHaveAttribute('target', '_blank')
  const field = page.locator('[aria-label="진료 분야로 동물병원 찾기"]')
  await expect(field.getByRole('link')).toHaveCount(6)
  await expect(field.getByRole('link', { name: '치과' })).toHaveAttribute('href', kakao('동물병원 치과'))
  await expect(page.getByRole('link', { name: '네이버 예약 되는 동물병원 찾기' })).toHaveAttribute('target', '_blank')
  await expect(page.getByRole('list', { name: '전화로 확인할 것' }).getByRole('listitem')).toHaveCount(5)
  await expect(main).toContainText('특정 병원을 골라 드리지 않아요')
  await expect(main).not.toContainText(JUDGE)
  await noSideScroll(page)

  // 바로가기 — 같은 화면 안에서
  await page.getByRole('navigation', { name: '건강 정보 바로가기' }).getByRole('link', { name: '동물병원 찾기' }).click()
  await expect(page.getByRole('heading', { level: 2, name: '동물병원 찾기' })).toBeInViewport()
  // 돌아가기는 고른 강아지로
  await expect(page.getByRole('link', { name: '오늘로 돌아가기' })).toHaveAttribute('href', `/today?dog=${dogId}`)

  // 예방접종 화면 아래에서도
  await page.goto(`/dogs/${dogId}/vaccines`)
  await page.getByRole('link', { name: '시기별 건강 정보 보기' }).click()
  await page.waitForURL(/\/health\?dog=.*#stages$/)
  await expect(page.getByRole('heading', { level: 2, name: '시기별 안내' })).toBeInViewport()
})

test('건강 정보: 로그인 없이 열림 · 증상 정보와 도움말에서 들어오기', async ({ page }) => {
  await page.goto('/symptoms')
  await page.getByText('예약 · 조건으로 찾기').click() // 12/4 예약 · 조건 검색은 한 단계 접힘
  await page.getByRole('link', { name: '조건으로 동물병원 찾기 · 전화로 확인할 것' }).click()
  await page.waitForURL(/\/health#hospitals$/)
  await expect(page.getByRole('heading', { level: 2, name: '동물병원 찾기' })).toBeInViewport()
  await expect(page.getByRole('link', { name: '로그인' })).toBeVisible()
  await noSideScroll(page)

  await openHelp(page)
  await expect(page.getByRole('heading', { level: 3, name: '건강 정보는?' })).toBeVisible()
  await page.getByRole('link', { name: '건강 정보 보기' }).click()
  await expect(page).toHaveURL(/\/health$/)
  await expect(page.locator('main')).not.toContainText(JUDGE)
})
