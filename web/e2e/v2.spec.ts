// 기능 2차 (2026-10-27 설계 docs/superpowers/specs/2026-10-27-v2-features-design.md) — 기능마다 폰·PC 로 돈다.
// 🔴 판정·추천 문구가 없는지도 같이 본다 (숫자와 사실만).
import { expect, request, test, type Page } from '@playwright/test'
import { dailyKcalDetail } from '../../functions/src/shared/nutrition'
import { login, noSideScroll, registerDog, reset, seedFood } from './helpers'

const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner' } // 에뮬레이터에서 규칙을 건너뛰는 관리자 표시
type Raw = Record<string, unknown>
const str = (v: string) => ({ stringValue: v })
const int = (v: number) => ({ integerValue: String(v) })
const time = (d: Date) => ({ timestampValue: d.toISOString() })
/** 규칙을 건너뛰고 문서를 바로 넣는다 (가족 기록·지난 날 기록처럼 화면으로는 못 만드는 것) */
async function put(path: string, fields: Raw) {
  const api = await request.newContext()
  const res = await api.patch(`${FS}/${path}`, { headers: OWNER, data: { fields } })
  expect(res.ok(), await res.text()).toBeTruthy()
  await api.dispose()
}
async function getDocJson(path: string) {
  const api = await request.newContext()
  const res = await api.get(`${FS}/${path}`, { headers: OWNER })
  const json = res.ok() ? await res.json() : null
  await api.dispose()
  return json as { fields: Record<string, Record<string, unknown>> } | null
}
const dogIdOf = (page: Page) => new URL(page.url()).searchParams.get('dog')!

async function addProduct(page: Page, search: string, pick: string, grams: number) {
  await page.getByRole('link', { name: '기록 추가' }).first().click()
  await page.waitForURL(/records\/new/)
  await page.getByLabel(/제품 검색/).fill(search)
  await page.getByRole('button', { name: pick, exact: true }).click()
  await page.getByLabel(/준 양/).fill(String(grams))
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
}

const JUDGE = /좋아요|많이 먹었|적게 먹었|살쪘|비만|추천|안전|괜찮아요/

test.beforeEach(async () => {
  await reset()
  await seedFood('seed-d', { kind: 'feed', productName: '급여 사료 3500', nameKey: '급여사료3500', kcalPerKg: 3500, toxic: false, createdBy: 'seed' })
  await seedFood('seed-e', { kind: 'treat', productName: '급여 간식 3500', nameKey: '급여간식3500', kcalPerKg: 3500, toxic: false, createdBy: 'seed' })
})

async function openEdit(page: Page) {
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '우리 강아지' }).click()
  await page.getByRole('link', { name: '정보 고치기' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('정보 고치기')
}

test('A 자동 급여 설정: 켜면 오늘 화면에 「자동 기록 중」, 끄면 사라진다', async ({ page }) => {
  await login(page, 'auto@example.com', '자동설정'); await registerDog(page, '보리')
  await openEdit(page)
  const form = page.getByRole('form', { name: '매일 자동 기록' })
  await expect(form).toContainText('정한 시각에 기록이 자동으로 들어가요. 안 준 날은 오늘 화면에서 「안 줬어요」를 눌러 주세요. 자동 기록은 정한 사람 이름으로 남아요.')
  await form.getByLabel('매일 자동 기록 켜기').check()
  // 사람 음식은 검색에 안 나온다 · 양 · 끼니를 안 고르면 저장되지 않는다
  await form.getByLabel('자동 기록할 제품 검색').fill('급여')
  await form.getByRole('button', { name: '급여 사료 3500', exact: true }).click()
  await form.getByLabel('끼니마다 주는 양 (g)').fill('80')
  await form.getByLabel('아침 시각').selectOption('7')
  await expect(form.getByLabel('저녁 시각')).toHaveValue('19')   // 기본 19시
  await noSideScroll(page)
  await form.getByRole('button', { name: '자동 기록 적용' }).click()
  await expect(form.getByRole('status')).toHaveText('자동 기록 설정을 적용했어요.')
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '오늘' }).click()
  await expect(page.locator('main')).toContainText('매일 7시·19시 80g 자동 기록 중')
  // 다시 열면 지금 설정이 채워져 있고, 끄면 사라진다
  await openEdit(page)
  await expect(form.getByLabel('매일 자동 기록 켜기')).toBeChecked()
  await expect(form).toContainText('자동 기록할 제품: 급여 사료 3500')
  await expect(form.getByLabel('끼니마다 주는 양 (g)')).toHaveValue('80')
  await form.getByLabel('매일 자동 기록 켜기').uncheck()
  await form.getByRole('button', { name: '자동 기록 적용' }).click()
  await expect(form.getByRole('status')).toHaveText('자동 기록을 껐어요.')
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '오늘' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('보리의 오늘')
  await expect(page.locator('main')).not.toContainText('자동 기록 중')
})

test('A 자동 급여 설정: 끼니를 하나도 안 고르면 저장하지 않는다', async ({ page }) => {
  await login(page, 'auto2@example.com', '자동설정'); await registerDog(page, '보리')
  await openEdit(page)
  const form = page.getByRole('form', { name: '매일 자동 기록' })
  await form.getByLabel('매일 자동 기록 켜기').check()
  await form.getByLabel('자동 기록할 제품 검색').fill('급여')
  await form.getByRole('button', { name: '급여 간식 3500', exact: true }).click()
  await form.getByLabel('끼니마다 주는 양 (g)').fill('10')
  await form.getByLabel('아침', { exact: true }).uncheck()
  await form.getByLabel('저녁', { exact: true }).uncheck()
  await form.getByRole('button', { name: '자동 기록 적용' }).click()
  await expect(form.getByRole('alert')).toContainText('끼니를 하나 이상')
  await expect(form.getByRole('status')).toHaveText('')
})

test('B 주간 통계: 날마다 열량 · 권장 선 · 가족별 횟수와 열량 · 열량 모름은 따로, 판정 없음', async ({ page }) => {
  await login(page, 'week@example.com', '테스터일'); await registerDog(page, '보리')
  const dog = dogIdOf(page)
  await addProduct(page, '급여', '급여 사료 3500', 100)        // 오늘 350 kcal
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
  await put('users/fam-uid', { displayName: str('가족이'), dogs: { arrayValue: { values: [str(dog)] } } })
  await put(`dogs/${dog}/records/fam-1`, { by: str('fam-uid'), foodId: str('seed-e'), amountG: int(50), at: time(twoDaysAgo) })   // 175 kcal
  await put(`dogs/${dog}/records/fam-2`, { by: str('fam-uid'), foodId: str('no-such-food'), amountG: int(20), at: time(new Date()) }) // 열량 모름
  await put(`dogs/${dog}/records/fam-3`, { by: str('fam-uid'), foodId: str('seed-d'), amountG: int(500), at: time(new Date()), cancelled: { booleanValue: true } }) // 취소
  await page.getByRole('link', { name: '이번 주 보기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '보리의 이번 주' })).toBeVisible()
  const days = page.getByRole('list', { name: '날마다 먹인 열량' }).getByRole('listitem')
  await expect(days).toHaveCount(7)
  await expect(days.nth(6)).toContainText('오늘')
  await expect(days.nth(6)).toContainText('권장 533 중 350')
  await expect(days.nth(6)).toContainText('열량 모름 1개')
  await expect(days.nth(4)).toContainText('권장 533 중 175')
  await expect(days.nth(0)).toContainText('권장 533 중 0')
  const main = page.locator('main')
  await expect(main).toContainText('열량을 모르는 기록 1개는 합계에서 빠졌어요')
  await expect(main).toContainText('권장 열량은 지금 체중(8 kg) 기준으로 계산했어요')
  const people = page.getByRole('list', { name: '가족별 기록' }).getByRole('listitem')
  await expect(people).toHaveCount(2)
  await expect(people.nth(0)).toContainText('가족이'); await expect(people.nth(0)).toContainText('2번 · 175 kcal')
  await expect(people.nth(1)).toContainText('테스터일'); await expect(people.nth(1)).toContainText('1번 · 350 kcal')
  await expect(main).not.toContainText(JUDGE)
  await expect(main).not.toContainText(/평균|많아요|적어요|부족|초과/)
  await noSideScroll(page)
})

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const label = (over: Raw) => ({ result: {
  productName: '치킨 고구마말이', brand: null, target: null, kind: 'treat', readable: true,
  crudeProtein: 30, crudeFat: 5, crudeFiber: 1, crudeAsh: 5, moisture: 20, kcalPerKg: 3500, existing: [], ...over,
} })

test('D 간식 「개」 단위: 1개 무게를 적어 두면 개로 기록 → 「3개 (15 g)」 · 자주 주는 것도 「3개」', async ({ page }) => {
  await login(page, 'piece@example.com', '개단위'); await registerDog(page, '보리')
  const dog = dogIdOf(page)
  await page.route('**/readLabel', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(label({})) }))
  await page.goto(`/foods/scan?dog=${dog}`)
  await page.locator('input[type=file]').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: PNG })
  await expect(page.getByLabel('제품 이름')).toHaveValue('치킨 고구마말이')
  // 사료로 바꾸면 1개 무게 칸이 없다
  await page.getByLabel('종류').selectOption('feed')
  await expect(page.getByLabel('1개 무게 (g, 선택)')).toHaveCount(0)
  await page.getByLabel('종류').selectOption('treat')
  await page.getByLabel('1개 무게 (g, 선택)').fill('600')
  await page.getByRole('button', { name: '제품 저장' }).click()
  // 범위 밖이면 저장되지 않는다 (입력칸 max 500)
  expect(await page.getByLabel('1개 무게 (g, 선택)').evaluate((el: HTMLInputElement) => el.validity.rangeOverflow)).toBe(true)
  await expect(page.getByRole('link', { name: '바로 기록하기' })).toHaveCount(0)
  await page.getByLabel('1개 무게 (g, 선택)').fill('5')
  await noSideScroll(page)
  await page.getByRole('button', { name: '제품 저장' }).click()
  await page.getByRole('link', { name: '바로 기록하기' }).click()
  await expect(page.getByText('이 제품은 1개 5 g 이에요.')).toBeVisible()
  await page.getByRole('button', { name: '개', exact: true }).click()
  await page.getByLabel('준 양 (개)').fill('3')
  await expect(page.getByText('15 g 으로 기록해요')).toBeVisible()
  await expect(page.locator('main')).toContainText('약 53 kcal')          // 15 g × 3500 = 52.5
  await noSideScroll(page)
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await expect(page.locator('.feed')).toContainText('3개 (15 g)')
  // 저장된 값: amountG 는 g, pieces 는 개수
  const list = await (await request.newContext()).get(`${FS}/dogs/${dog}/records`, { headers: OWNER })
  const recs = (await list.json()).documents as { fields: Record<string, { integerValue?: string; doubleValue?: number }> }[]
  expect(recs).toHaveLength(1)
  expect(Number(recs[0].fields.amountG.integerValue ?? recs[0].fields.amountG.doubleValue)).toBe(15)
  expect(Number(recs[0].fields.pieces.integerValue ?? recs[0].fields.pieces.doubleValue)).toBe(3)
  // 자주 주는 것: 마지막에 개로 줬으니 「3개」, 누르면 개로 채워진다 (바로 저장하지 않는다)
  const quick = page.locator('.frequent-foods').getByRole('link', { name: '치킨 고구마말이 3개', exact: true })
  await expect(quick).toBeVisible()
  await quick.click()
  await expect(page.getByLabel('준 양 (개)')).toHaveValue('3')
  await expect(page).toHaveURL(/\/records\/new/)
  // g 으로 바꾸면 숫자도 g 으로 바뀐다
  await page.getByRole('button', { name: 'g', exact: true }).click()
  await expect(page.getByLabel('준 양 (g)')).toHaveValue('15')
  // 수치 고치기에서 1개 무게가 채워져 있고 고칠 수 있다
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '음식 관리' }).click()
  await page.getByRole('link', { name: '치킨 고구마말이 수치 고치기' }).click()
  await expect(page.getByLabel('1개 무게 (g, 선택)')).toHaveValue('5')
  await page.getByLabel('1개 무게 (g, 선택)').fill('4.5')
  await page.getByRole('button', { name: '고친 숫자 저장' }).click()
  await expect(page.getByText('제품 숫자를 고쳤어요')).toBeVisible()
})

test('2-a 남은 열량 안의 간식: 권장보다 적게 먹인 날만, 간식·열량 있는 것만, 권하는 말 없이 계산값', async ({ page }) => {
  await seedFood('roll', { kind: 'treat', productName: '치킨 고구마말이', nameKey: '치킨고구마말이', kcalPerKg: 3150, gramsPerPiece: 9, toxic: false, createdBy: 'seed' })
  await seedFood('nokcal', { kind: 'treat', productName: '열량 모르는 간식', nameKey: '열량모르는간식', kcalPerKg: null, toxic: false, createdBy: 'seed' })
  await login(page, 'fit@example.com', '남은열량'); await registerDog(page, '보리')
  const fit = page.getByRole('group', { name: '남은 열량 계산' })
  await expect(page.locator('main')).toContainText('권장까지 533 kcal')
  await expect(fit).toHaveCount(0)                                   // 자주 주는 것이 없으면 칸이 없다
  await addProduct(page, '급여', '급여 사료 3500', 50)              // 175 kcal → 남은 358
  await addProduct(page, '치킨', '치킨 고구마말이', 10)             // 31.5 → 32 kcal 쯤
  await addProduct(page, '열량', '열량 모르는 간식', 5)
  await expect(page.locator('main')).toContainText('권장 533 kcal 중 207 kcal')
  // 남은 326 kcal ÷ 3150 × 1000 = 103.49 g → 103 g · 1개 9 g → 11.499 → 약 11개 (사료·열량 모름 간식은 없다)
  await expect(fit.getByRole('listitem')).toHaveCount(1)
  await expect(fit).toContainText('치킨 고구마말이 약 103 g (약 11개)')
  await expect(fit).toContainText('남은 열량을 이 간식 하나로 채울 때의 계산값이에요')
  await expect(fit).not.toContainText(/주세요|추천|좋아요|안전/)
  await noSideScroll(page)
  // 권장을 넘기면 칸이 사라진다
  await addProduct(page, '급여', '급여 사료 3500', 200)
  await expect(page.locator('main')).toContainText('권장량보다')
  await expect(fit).toHaveCount(0)
})

test('C 체중 기록: 남기면 목록·꺾은선에 쌓이고, 개의 체중과 하루 권장이 새 값으로 바뀐다', async ({ page }) => {
  await login(page, 'weight@example.com', '테스터일'); await registerDog(page, '보리')
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '우리 강아지' }).click()
  await page.getByRole('link', { name: '체중 기록' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '보리 체중 기록' })).toBeVisible()
  await expect(page.getByText('안고 잰 뒤 본인 몸무게를 빼세요')).toBeVisible()
  await expect(page.getByText('아직 체중 기록이 없어요.')).toBeVisible()
  await page.getByLabel('체중 (kg)').fill('9')
  await page.getByRole('button', { name: '체중 남기기' }).click()
  await expect(page.getByRole('status')).toContainText('9 kg 을 남겼어요')
  const list = page.getByRole('list', { name: '체중 기록 목록' }).getByRole('listitem')
  await expect(list).toHaveCount(1)
  await expect(list.first()).toContainText('테스터일')
  await page.getByLabel('체중 (kg)').fill('10.5')
  await page.getByRole('button', { name: '체중 남기기' }).click()
  await expect(list).toHaveCount(2)
  await expect(list.first()).toContainText('10.5 kg')                 // 최근 것이 위
  await expect(page.getByRole('img', { name: '최근 체중 9 kg, 10.5 kg' })).toBeVisible()
  await expect(page.locator('main')).not.toContainText(JUDGE)
  await expect(page.locator('main')).not.toContainText(/늘었|줄었|정상|과체중|저체중/)
  await noSideScroll(page)
  // 우리 강아지: 체중과 하루 권장이 새 값
  await page.getByRole('link', { name: '우리 강아지로' }).click()
  const expected = dailyKcalDetail({ birthYm: '2021-03', weightKg: 10.5, neutered: true, walkMinPerDay: 60 }).kcal
  await expect(page.locator('main')).toContainText('10.5 kg')
  await expect(page.locator('main')).toContainText(`${expected} kcal`)
  await expect(page.locator('main')).not.toContainText('533 kcal')
})

test('2-b 조건으로 찾기: 종류·조단백·조지방·열량으로 거르고, 이름순, 사람 음식·숨긴 제품은 없다', async ({ page }) => {
  await seedFood('f-hi', { kind: 'feed', productName: '하 단백 사료', nameKey: '하단백사료', crudeProtein: 30, crudeFat: 12, kcalPerKg: 3600, toxic: false, createdBy: 'seed' })
  await seedFood('f-ga', { kind: 'treat', productName: '가 간식', nameKey: '가간식', crudeProtein: 20, crudeFat: 5, kcalPerKg: null, kcalEstimated: 3100, toxic: false, createdBy: 'seed' })
  await seedFood('f-hum', { kind: 'human', productName: '삶은 고구마', nameKey: '삶은고구마', kcalPerKg: null, toxic: false, createdBy: 'seed' })
  await login(page, 'find@example.com', '찾는사람'); await registerDog(page, '보리')
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '음식 관리' }).click()
  await page.getByRole('link', { name: '조건으로 찾기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '조건으로 찾기' })).toBeVisible()
  await expect(page.getByText('다른 사용자가 성분표로 등록한 숫자예요. 봉투에서 한 번 더 확인해 주세요.')).toBeVisible()
  const items = page.getByRole('list', { name: '찾은 제품 목록' }).getByRole('listitem')
  // seed-d · seed-e · f-hi · f-ga — 사람 음식 없음, 이름순
  await expect(items).toHaveCount(4)
  await expect(items.nth(0)).toContainText('가 간식')
  await expect(items.nth(0)).toContainText('추정')
  await expect(page.locator('main')).not.toContainText('삶은 고구마')
  await page.getByLabel('조단백 (% 이상)').fill('25')
  await expect(items).toHaveCount(1)
  await expect(items.first()).toContainText('하 단백 사료')
  await expect(items.first()).toContainText('조단백 30% · 조지방 12% · 3600 kcal/kg')
  await page.getByLabel('조단백 (% 이상)').fill('')
  await page.getByLabel('조지방 (% 이하)').fill('10')
  await expect(items).toHaveCount(1)
  await expect(items.first()).toContainText('가 간식')
  await page.getByLabel('조지방 (% 이하)').fill('')
  await page.getByRole('button', { name: '간식', exact: true }).click()
  await expect(items).toHaveCount(2)
  await expect(page.locator('main')).not.toContainText(/추천|좋은 순|좋아요/)
  await noSideScroll(page)
  await page.getByRole('link', { name: '가 간식 기록하기' }).click()
  await expect(page).toHaveURL(/\/records\/new\?.*food=f-ga/)
  await expect(page.getByText('선택한 제품:')).toContainText('가 간식')
})

test('3 증상 정보(틀): 검수된 내용이 없으면 「출처 확인 중」 + 병원 찾기 링크만, 응급 칸은 숨김', async ({ page }) => {
  await login(page, 'sym@example.com', '증상'); await registerDog(page, '보리')
  await page.getByRole('link', { name: '증상 정보' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '증상 정보' })).toBeVisible()
  await expect(page.getByText('증상 정보는 출처 확인 중이에요.')).toBeVisible()
  await expect(page.getByText('(예시) 채울 자리')).toHaveCount(0)               // reviewed: false 는 안 보인다
  await expect(page.getByRole('heading', { name: '바로 동물병원에 가야 하는 신호' })).toHaveCount(0)
  const near = page.getByRole('link', { name: '가까운 동물병원 찾기' })
  await expect(near).toHaveAttribute('href', `https://map.kakao.com/?q=${encodeURIComponent('동물병원')}`)
  await expect(near).toHaveAttribute('target', '_blank')
  await expect(page.getByRole('link', { name: '24시 동물병원 찾기' })).toHaveAttribute('href', `https://map.kakao.com/?q=${encodeURIComponent('24시 동물병원')}`)
  await expect(page.locator('main')).not.toContainText(JUDGE)
  await noSideScroll(page)
  // 도움말에서도 (로그인 없이) 간다
  await page.goto('/help')
  await page.getByRole('link', { name: '증상 정보 보기' }).click()
  await expect(page).toHaveURL(/\/symptoms/)
})
