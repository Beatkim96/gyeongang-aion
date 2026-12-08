// 기능 2차 (2026-10-27 설계 docs/superpowers/specs/2026-10-27-v2-features-design.md) — 기능마다 폰·PC 로 돈다.
// 🔴 판정·추천 문구가 없는지도 같이 본다 (숫자와 사실만).
import { expect, request, test, type Page } from '@playwright/test'
import { dailyKcalDetail } from '../../functions/src/shared/nutrition'
import { login, noSideScroll, openHelp, registerDog, reset, seedFood } from './helpers'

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
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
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

/** 홈(우리 강아지) → 강아지 카드의 › (강아지 정보) → 정보 고치기 (2026-11-04 개편: 강아지 정보는 메뉴에 없다) */
async function openEdit(page: Page) {
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '오늘', exact: true }).click()
  await page.getByRole('link', { name: '강아지 정보' }).click()
  await page.getByRole('link', { name: '정보 고치기' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('정보 고치기')
}

test('A 자동 급여 설정: 켜면 오늘 화면에 「자동 기록 중」, 끄면 사라진다', async ({ page }) => {
  await login(page, 'auto@example.com', '자동설정'); await registerDog(page, '보리')
  await openEdit(page)
  const form = page.getByRole('form', { name: '매일 자동 기록' })
  // 첫 문장은 바로, 나머지 두 문장은 「안 준 날은요」 안에 접혀 있다 (2026-11-04 개편 — 글 줄이기, 문장은 그대로)
  await expect(form).toContainText('정한 시각에 기록이 자동으로 들어가요.')
  await expect(form).toContainText('안 준 날은 오늘 화면에서 「안 줬어요」를 눌러 주세요. 자동 기록은 정한 사람 이름으로 남아요.')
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
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '오늘', exact: true }).click()
  await expect(page.locator('main')).toContainText('매일 7시·19시 80g 자동 기록 중')
  // 다시 열면 지금 설정이 채워져 있고, 끄면 사라진다
  await openEdit(page)
  await expect(form.getByLabel('매일 자동 기록 켜기')).toBeChecked()
  await expect(form).toContainText('자동 기록할 제품: 급여 사료 3500')
  await expect(form.getByLabel('끼니마다 주는 양 (g)')).toHaveValue('80')
  await form.getByLabel('매일 자동 기록 켜기').uncheck()
  await form.getByRole('button', { name: '자동 기록 적용' }).click()
  await expect(form.getByRole('status')).toHaveText('자동 기록을 껐어요.')
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '오늘', exact: true }).click()
  await expect(page.getByText(/보리의 오늘/)).toBeVisible()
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

test('자동 기록 「안 줬어요」는 「되돌리기」로 다시 합계에 들어간다', async ({ page }) => {
  await login(page, 'undo@example.com', '테스터일'); await registerDog(page, '보리')
  const dog = dogIdOf(page)
  await put('users/fam-uid', { displayName: str('가족이'), dogs: { arrayValue: { values: [str(dog)] } } })
  await put(`dogs/${dog}/records/auto-1`, { by: str('fam-uid'), foodId: str('seed-e'), amountG: int(50), at: time(new Date()), auto: { booleanValue: true } })
  const row = page.locator('.feed li').first()
  await expect(row).toContainText('175 kcal')
  await row.getByRole('button', { name: /안 줬어요$/ }).click()
  await expect(row).toHaveClass(/feed-off/)
  await expect(row.getByRole('button', { name: /안 줬어요$/ })).toHaveCount(0)
  await row.getByRole('button', { name: /안 줬어요 되돌리기$/ }).click()
  await expect(row).not.toHaveClass(/feed-off/)
  await expect(row.getByRole('button', { name: /안 줬어요$/ })).toBeVisible()
  await expect.poll(async () => (await getDocJson(`dogs/${dog}/records/auto-1`))?.fields.cancelled?.booleanValue).toBe(false)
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
  await expect(days.nth(6)).toContainText('350 kcal')
  await expect(days.nth(6)).toContainText('열량 모름 1개')
  await expect(days.nth(4)).toContainText('175 kcal')
  await expect(days.nth(0)).toContainText('기록 없음') // 11/16: 기록 없는 날은 0 이 아니라 「기록 없음」
  await expect(page.getByRole('group', { name: '이번 주 요약' })).toContainText('533 kcal')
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
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '음식', exact: true }).click()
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
  const stats = page.getByRole('group', { name: '오늘 열량' })
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '0 / 533 kcal')
  await expect(stats).toContainText('남은 열량')
  await expect(stats).toContainText('533 kcal')
  await expect(fit).toHaveCount(0)                                   // 자주 주는 것이 없으면 칸이 없다
  await addProduct(page, '급여', '급여 사료 3500', 50)              // 175 kcal → 남은 358
  await addProduct(page, '치킨', '치킨 고구마말이', 10)             // 31.5 → 32 kcal 쯤
  await addProduct(page, '열량', '열량 모르는 간식', 5)
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '207 / 533 kcal')
  // 남은 326 kcal ÷ 3150 × 1000 = 103.49 g → 103 g · 1개 9 g → 11.499 → 약 11개 (사료·열량 모름 간식은 없다)
  await expect(fit.getByRole('listitem')).toHaveCount(1)
  await expect(fit).toContainText('치킨 고구마말이 약 103 g (약 11개)')
  await expect(fit).toContainText('남은 열량을 이 간식 하나로 채울 때의 계산값이에요')
  await expect(fit).not.toContainText(/주세요|추천|좋아요|안전/)
  await noSideScroll(page)
  // 권장을 넘기면 칸이 사라진다
  await addProduct(page, '급여', '급여 사료 3500', 200)
  await expect(stats).toContainText('권장보다 더')
  await expect(fit).toHaveCount(0)
})

test('C 체중 기록: 남기면 목록·꺾은선에 쌓이고, 개의 체중과 하루 권장이 새 값으로 바뀐다', async ({ page }) => {
  await login(page, 'weight@example.com', '테스터일'); await registerDog(page, '보리')
  await page.getByRole('link', { name: '강아지 정보' }).click()   // 홈 강아지 카드의 ›
  await page.getByRole('link', { name: '체중 기록' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '보리 체중 기록' })).toBeVisible()
  await expect(page.getByText('체중을 모르면 — 안고 재기')).toBeVisible() // 11/16 예전 힌트 「안고 잰 뒤 본인 몸무게를 빼세요」 → 계산 칸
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
  await page.getByRole('link', { name: '건강으로' }).click()
  const expected = dailyKcalDetail({ birthYm: '2021-03', weightKg: 10.5, neutered: true, walkMinPerDay: 60 }).kcal
  await expect(page.locator('main')).toContainText('10.5 kg')
  await expect(page.locator('main')).toContainText(`${expected} kcal`)
  await expect(page.locator('main')).not.toContainText('533 kcal')
})

test('체중 · 산책 고치기 · 지우기 (11/25): 남긴 본인만, 최근 체중을 바꾸면 개 체중도 따라간다', async ({ page }) => {
  page.on('dialog', d => d.accept()) // 「기록을 지울까요?」 확인
  await login(page, 'weight-fix@example.com', '고치는사람'); await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  // 산책: 25분 → 고치기 30분 → 지우기
  await page.getByRole('button', { name: '산책 기록' }).click()
  await page.getByLabel('산책 시간 (분)', { exact: true }).fill('25')
  await page.getByRole('button', { name: '산책 저장' }).click()
  await expect(page.locator('main')).toContainText('오늘 산책 25분')
  await page.getByRole('button', { name: '산책 25분 기록 고치기' }).click()
  const walkEdit = page.getByRole('form', { name: '산책 기록 고치기' })
  await walkEdit.getByLabel('고칠 산책 시간 (분)').fill('601')
  await expect(walkEdit.getByRole('button', { name: '고친 값 저장' })).toBeDisabled()
  await walkEdit.getByLabel('고칠 산책 시간 (분)').fill('30')
  await walkEdit.getByRole('button', { name: '고친 값 저장' }).click()
  await expect(page.locator('main')).toContainText('오늘 산책 30분')
  await page.getByRole('button', { name: '산책 30분 기록 지우기' }).click()
  await expect(page.locator('main')).toContainText('오늘 산책 0분')
  await expect(page.locator('main')).toContainText('오늘 산책 기록이 없어요.')
  // 체중: 9 → 10.5 남기고, 최근 10.5 를 11 로 고치면 개 체중 11, 지우면 9 로 돌아간다
  await page.goto(`/dogs/${dog}/weight`)
  const kgInput = page.getByLabel('체중 (kg)', { exact: true })
  await kgInput.fill('9'); await page.getByRole('button', { name: '체중 남기기' }).click()
  const list = page.getByRole('list', { name: '체중 기록 목록' }).getByRole('listitem')
  await expect(list).toHaveCount(1)
  await kgInput.fill('10.5'); await page.getByRole('button', { name: '체중 남기기' }).click()
  await expect(list).toHaveCount(2)
  await page.getByRole('button', { name: '10.5 kg 기록 고치기' }).click()
  const weightEdit = page.getByRole('form', { name: '체중 기록 고치기' })
  await weightEdit.getByLabel('고칠 체중 (kg)').fill('120')
  await expect(weightEdit.getByRole('button', { name: '고친 값 저장' })).toBeDisabled()
  await weightEdit.getByLabel('고칠 체중 (kg)').fill('11')
  await weightEdit.getByRole('button', { name: '고친 값 저장' }).click()
  await expect(page.getByRole('status')).toContainText('11 kg 으로 고쳤어요')
  await expect(list.first()).toContainText('11 kg')
  await page.getByRole('button', { name: '11 kg 기록 지우기' }).click()
  await expect(list).toHaveCount(1)
  await expect(page.getByRole('status')).toContainText('9 kg 으로 돌아갔어요')
  await page.getByRole('link', { name: '건강으로' }).click()
  await expect(page.locator('main')).toContainText('9 kg')
  // 가족이 남긴 기록엔 버튼이 없다 (규칙을 건너뛰어 넣은 기록)
  const meUid = ((await getDocJson(`dogs/${dog}`))!.fields.members as { arrayValue: { values: { stringValue: string }[] } }).arrayValue.values[0].stringValue
  const members = (uids: string[]) => ({ members: { arrayValue: { values: uids.map(str) } } })
  await put(`dogs/${dog}?updateMask.fieldPaths=members`, members([meUid, 'uid-family']))
  await put(`dogs/${dog}/weights/w-family`, { kg: { doubleValue: 12 }, at: time(new Date()), by: str('uid-family') })
  await page.goto(`/dogs/${dog}/weight`)
  await expect(list).toHaveCount(2)
  await expect(page.getByRole('button', { name: '12 kg 기록 고치기' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '12 kg 기록 지우기' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '9 kg 기록 지우기' })).toBeVisible()
  // 2026-11-29 M2 — 그 가족이 빠지면 관리자(나)에게 지우기만 보인다 (고치기는 없음)
  await put(`dogs/${dog}?updateMask.fieldPaths=members`, members([meUid]))
  await page.goto(`/dogs/${dog}/weight`)
  await expect(page.getByRole('button', { name: '12 kg 기록 지우기' })).toBeVisible()
  await expect(page.getByRole('button', { name: '12 kg 기록 고치기' })).toHaveCount(0)
})

// 12/6 운영 확인: 실제 목록은 96개라 한 번에 다 그리면 폰 25장이었다 → 20줄씩 + 「더 보기」. 위험 식품 화면에도 위쪽 버튼 줄
test('2-b 조건으로 찾기: 20줄씩 그리고 「더 보기」, 조건을 바꾸면 처음 20줄부터 · 위험 식품에서 버튼 줄로 돌아온다', async ({ page }) => {
  for (let i = 1; i <= 23; i++) await seedFood(`many-${i}`, { kind: 'feed', productName: `많은 사료 ${String(i).padStart(2, '0')}`, nameKey: `많은사료${i}`, crudeProtein: 20 + i, crudeFat: 10, kcalPerKg: 3500, toxic: false, createdBy: 'seed' })
  await login(page, 'findmany@example.com', '많이'); await registerDog(page, '보리')
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '음식', exact: true }).click()
  const tabs = page.getByRole('navigation', { name: '공용 제품 보기' })
  await tabs.getByRole('link', { name: '조건으로 찾기' }).click()
  const items = page.getByRole('list', { name: '찾은 제품 목록' }).getByRole('listitem')
  await expect(items).toHaveCount(20)
  const more = page.getByRole('button', { name: /^더 보기/ })
  await expect(more).toContainText('20 /')
  await more.click()
  await expect(more).toHaveCount(0)
  expect(await items.count()).toBeGreaterThanOrEqual(23)
  // 조건을 바꾸면 다시 처음 20줄부터
  await page.getByLabel('조단백 (% 이상)').fill('21')
  await expect(items).toHaveCount(20)
  await noSideScroll(page)
  // 위험 식품 화면에도 같은 버튼 줄 — 찾기로 바로 돌아온다
  await tabs.getByRole('link', { name: '위험 식품' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '위험 식품 목록' })).toBeVisible()
  await expect(tabs.getByRole('link', { name: '위험 식품' })).toHaveAttribute('aria-current', 'page')
  await tabs.getByRole('link', { name: '조건으로 찾기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '조건으로 찾기' })).toBeVisible()
})

test('2-b 조건으로 찾기: 종류·조단백·조지방·열량으로 거르고, 이름순, 사람 음식·숨긴 제품은 없다', async ({ page }) => {
  await seedFood('f-hi', { kind: 'feed', productName: '하 단백 사료', nameKey: '하단백사료', crudeProtein: 30, crudeFat: 12, kcalPerKg: 3600, toxic: false, createdBy: 'seed' })
  await seedFood('f-ga', { kind: 'treat', productName: '가 간식', nameKey: '가간식', crudeProtein: 20, crudeFat: 5, kcalPerKg: null, kcalEstimated: 3100, toxic: false, createdBy: 'seed' })
  await seedFood('f-hum', { kind: 'human', productName: '삶은 고구마', nameKey: '삶은고구마', kcalPerKg: null, toxic: false, createdBy: 'seed' })
  await login(page, 'find@example.com', '찾는사람'); await registerDog(page, '보리')
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '음식', exact: true }).click()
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

test('3 증상 정보: 검수 끝난 응급 신호 · 증상 카드가 출처와 함께 보이고, 병원 찾기 링크', async ({ page }) => {
  await login(page, 'sym@example.com', '증상'); await registerDog(page, '보리')
  // 12/5: 증상 정보는 「건강」 안의 「알아 두기」에서
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '건강', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: '건강' })).toBeVisible()
  await page.getByRole('link', { name: '증상 정보' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '증상 정보' })).toBeVisible()
  // 12/2 공개 — 응급 신호와 증상 카드가 보이고 「출처 확인 중」은 없다
  await expect(page.getByText('증상 정보는 출처 확인 중이에요.')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '바로 동물병원에 가야 하는 신호' })).toBeVisible()
  // 12/5 응급 신호는 접힌 블록 — 누르면 그 자리에서 펼쳐진다
  await expect(page.getByText('소변을 보려고 힘을 주는데 안 나오거나, 소변이 전혀 나오지 않음')).toBeHidden()
  await page.getByRole('heading', { name: '바로 동물병원에 가야 하는 신호' }).click()
  await expect(page.getByText('소변을 보려고 힘을 주는데 안 나오거나, 소변이 전혀 나오지 않음')).toBeVisible()
  // 12/4 읽기 편하게 — 출처는 「출처 보기」에 접혀 있고, 열면 그대로 다 있다
  await expect(page.getByRole('link', { name: /Cornell/ })).toHaveCount(0)
  await page.locator('.care-box').getByText('출처 보기').click()
  await expect(page.getByRole('link', { name: /Cornell Riney Canine Health Center — When to go to the ER/ })).toBeVisible()
  const near = page.getByRole('link', { name: '가까운 동물병원 찾기' })
  await expect(near).toHaveAttribute('href', `https://map.kakao.com/?q=${encodeURIComponent('동물병원')}`)
  await expect(near).toHaveAttribute('target', '_blank')
  await expect(page.getByRole('link', { name: '24시 동물병원 찾기' })).toHaveAttribute('href', `https://map.kakao.com/?q=${encodeURIComponent('24시 동물병원')}`)
  // 11/25 예약 연결 — 네이버 검색 링크(새 탭), 특정 병원 아님
  await page.getByText('예약 · 조건으로 찾기').click()
  const book = page.getByRole('link', { name: '네이버 예약 되는 동물병원 찾기' })
  await expect(book).toHaveAttribute('href', `https://search.naver.com/search.naver?query=${encodeURIComponent('동물병원 네이버예약')}`)
  await expect(book).toHaveAttribute('target', '_blank')
  await expect(page.locator('main')).not.toContainText(JUDGE)
  await noSideScroll(page)
  // 12/4 증상 고르기 → 증상별 화면: 병원 신호 상자가 맨 위, 원인 · 출처는 접힘, 강아지(?dog=)를 들고 간다
  await page.getByRole('link', { name: '구토', exact: true }).click()
  await expect(page).toHaveURL(/\/symptoms\/vomiting\?dog=/)
  await expect(page.getByRole('heading', { level: 1, name: '구토' })).toBeVisible()
  await expect(page.locator('.care-box')).toContainText('24시간 넘게 이어짐')
  await expect(page.getByText('소화기 질환')).toBeHidden()
  await page.getByText('흔히 알려진 원인의 예시').click()
  await expect(page.getByText('소화기 질환')).toBeVisible()
  await page.getByText('출처 보기').click()
  await expect(page.getByRole('link', { name: /Merck Veterinary Manual/ }).first()).toBeVisible()
  await expect(page.locator('main')).toContainText('진단과 치료는 수의사에게 받으세요')
  await expect(page.locator('main')).not.toContainText(JUDGE)
  await noSideScroll(page)
  await page.getByRole('link', { name: '‹ 증상 정보' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '증상 정보' })).toBeVisible()
  // 없는 증상 주소는 고르기 화면으로
  await page.goto('/symptoms/nope')
  await expect(page).toHaveURL(/\/symptoms$/)
  // 도움말에서도 (로그인 없이) 간다
  await openHelp(page)
  await page.getByRole('link', { name: '증상 정보 보기' }).click()
  await expect(page).toHaveURL(/\/symptoms/)
})
