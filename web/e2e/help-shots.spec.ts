// 도움말 참고 사진 캡처 — 자동 시험이 아니라 src/assets/help/*.webp 를 다시 만들 때만 돈다 (SHOTS=1 · phone 프로젝트).
//   cd .. && SHOTS=1 npx firebase emulators:exec --only auth,firestore --project gyeongang-164e8 "npm --prefix web run e2e:run -- help-shots --project=phone"
//   → HELP_SHOTS_DIR (기본 ../../docs/design/2026-11-05/help) 에 {이름}.png (폰 폭 390 · 2배율 · 화면 조각만)
//   → 그다음 docs/design/2026-11-05/help/to_webp.py 가 560px 폭 webp 로 바꿔 src/assets/help/ 에 넣는다
// 2026-11-05: 11/4 개편 뒤 옛 사진(10/20)이 전부 다른 화면이라 다시 찍는다. 장면은 HelpPage.tsx 의 문답 순서와 같다.
// 2026-12-06: 12/5 개편(오늘 · 음식 · 건강, 오늘 첫 화면 재배치) 뒤 다시 찍음
import { test, expect, type Locator, type Page } from '@playwright/test'
import { login, openHelp, reset, seedFood } from './helpers'
import path from 'node:path'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const DIR = process.env.HELP_SHOTS_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/design/2026-11-05/help')
test.skip(process.env.SHOTS !== '1', 'SHOTS=1 일 때만')
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })

const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

async function shot(el: Locator, name: string) {
  await el.scrollIntoViewIfNeeded()
  await el.page().waitForTimeout(700) // 그림 로드·차오르는 연출이 끝난 뒤
  await el.screenshot({ path: path.join(DIR, `${name}.png`), animations: 'disabled' })
}
const cardWith = (page: Page, heading: string | RegExp) => page.locator('main .card', { has: page.getByRole('heading', { name: heading }) }).first()

test('도움말 사진', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', '폰 폭만')
  test.setTimeout(240_000)
  mkdirSync(DIR, { recursive: true })
  await reset()
  await seedFood('seed-a', { kind: 'feed', productName: '샘플 사료 어덜트', nameKey: '샘플사료어덜트', kcalPerKg: 3600, toxic: false, createdBy: 'seed' })
  await seedFood('seed-b', { kind: 'treat', productName: '치킨 고구마말이', nameKey: '치킨고구마말이', kcalPerKg: 2700, gramsPerPiece: 5, toxic: false, createdBy: 'seed' })
  await seedFood('seed-c', { kind: 'treat', productName: '수제 오리 육포', nameKey: '수제오리육포', kcalPerKg: null, toxic: false, createdBy: 'seed' })
  // 아래 탭바(position: fixed)는 조각 사진 가운데에 겹쳐 찍히므로 숨긴다 — 문서마다 다시 넣는다
  await page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.nav { display: none !important }'; document.head.appendChild(s) }) })
  await login(page, 'help@example.com', '진기')

  // 01 강아지 등록 — 칸을 채운 상태의 폼
  await page.waitForURL(/\/dogs\/new/)
  await page.locator('input[name=name]').fill('몽이')
  await page.locator('input[name=weightKg]').fill('8')
  await page.locator('input[name=birthYm]').fill('2021-03')
  await page.locator('input[name=neutered]').check()
  await page.locator('input[name=walkMinPerDay]').fill('60')
  await page.locator('input[name=breed]').fill('비숑 프리제')
  await shot(page.locator('main .card', { has: page.locator('input[name=name]') }).first(), '01_register') // 첫 카드는 「예시 강아지로 시작하기」라 등록 칸이 든 카드를 고른다
  await page.getByRole('button', { name: /등록/ }).click()
  await page.waitForURL(/\/today/)
  const dogId = new URL(page.url()).searchParams.get('dog')!

  // 내 이름으로 등록한 음식 — 음식 관리·수치 고치기 장면용 (createdBy 가 내 uid 여야 보인다)
  const docs = (await (await fetch('http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents/dogs', { headers: { Authorization: 'Bearer owner' } })).json()).documents as { fields: { members: { arrayValue: { values: { stringValue: string }[] } } } }[]
  const uid = docs[0].fields.members.arrayValue.values[0].stringValue
  await seedFood('mine-a', { kind: 'feed', productName: '로얄캐닌 미니 인도어 어덜트', nameKey: '로얄캐닌미니인도어어덜트', kcalPerKg: 3737, toxic: false, createdBy: uid })
  await seedFood('mine-b', { kind: 'treat', productName: '포켄스 덴티페어리', nameKey: '포켄스덴티페어리', kcalPerKg: 3100, gramsPerPiece: 12, toxic: false, createdBy: uid })
  await seedFood('mine-c', { kind: 'human', productName: '고구마(찐 것)', nameKey: '고구마찐것', kcalPerKg: 1280, toxic: false, createdBy: uid })

  // 04 기록 — 제품 고르고 양 적은 상태
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.waitForURL(/records\/new/)
  await page.getByLabel(/제품 검색/).fill('로얄')
  await page.getByRole('button', { name: '로얄캐닌 미니 인도어 어덜트', exact: true }).click()
  await page.getByLabel(/준 양/).fill('80')
  await shot(page.locator('main .card').first(), '04_record')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  // 두 번째 기록 — 간식 (자주 주는 것에 둘이 뜨게)
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByLabel(/제품 검색/).fill('치킨')
  await page.getByRole('button', { name: '치킨 고구마말이', exact: true }).click()
  await page.getByLabel(/준 양/).fill('3')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)

  // 02 홈 사료통 · 06 계산 근거 · 09 자주 주는 것
  await page.waitForTimeout(1200) // 차오르는 연출 900ms
  await shot(page.locator('.jar-card'), '02_today')
  await page.locator('details.basis > summary').click()
  await shot(page.locator('details.basis'), '06_basis')
  await shot(page.locator('.jar-frequent'), '09_frequent') // 12/5: 자주 주는 것은 사료통 카드 안으로 올라왔다

  // 05 열량 모름 기록 — 열량 없는 간식을 기록하면 목록엔 보이고 합계에서 빠진다
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByLabel(/제품 검색/).fill('수제')
  await page.getByRole('button', { name: '수제 오리 육포', exact: true }).click()
  await page.getByLabel(/준 양/).fill('10')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  const feedCard = cardWith(page, '오늘 준 것')
  await expect(feedCard).toContainText('열량 모름')
  await shot(feedCard, '05_feed')
  // 11 잘못 기록했어요 → 확인 창 (11/19부터 아예 지운다). 사진은 누르기 전 줄
  await shot(feedCard, '11_cancel')

  // 03 성분표 찍기 · 03b 읽은 숫자 확인 (서버 함수는 흉내 — 실제 봉투 숫자 예시)
  await page.route('**/readLabel', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: {
    productName: '내추럴 밸런스 연어 어덜트', brand: '내추럴 밸런스', target: '성견', kind: 'feed',
    crudeProtein: 26, crudeFat: 15, crudeFiber: 4, crudeAsh: 7.5, moisture: 10, calcium: 1.1, phosphorus: 0.9,
    kcalPerKg: 3650, kcalUnitNote: '3,650 kcal/kg', readable: true, kcalEstimated: null, carbEstimated: 37.5, existing: [],
    meta: { model: 'mock', fallback: false, inputTokens: 0, outputTokens: 0, ms: 0, costKrw: 0 } } }) }))
  await page.goto(`/foods/scan?dog=${dogId}`)
  await shot(page.locator('main .card').first(), '03_scan')
  await page.locator('input[type=file]').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: PNG_1PX })
  await expect(page.getByLabel('제품 이름')).toHaveValue('내추럴 밸런스 연어 어덜트')
  await shot(cardWith(page, '읽은 숫자를 확인해 주세요'), '03b_confirm')

  // 07 독성 · 주의 — 사람 음식에서 포도를 고르면 열량 대신 경고
  await page.goto(`/records/new?dog=${dogId}`)
  await page.getByRole('button', { name: '사람 음식', exact: true }).click()
  await page.getByRole('button', { name: '과일', exact: true }).click()
  await page.getByRole('button', { name: '포도(캠벨얼리, 생것)', exact: true }).click()
  await page.getByLabel(/준 양/).fill('20')
  await expect(page.locator('.warn')).toBeVisible()
  // 과일 목록 전체는 너무 길다 — 고른 품목(독성 뱃지)부터 「그래도 기록하기」까지만
  const picked = page.getByRole('button', { name: '포도(캠벨얼리, 생것)', exact: true })
  await picked.evaluate(el => el.scrollIntoView({ block: 'start' }))
  await page.waitForTimeout(500)
  const [a, c, sb] = await Promise.all([picked.boundingBox(), page.locator('main .card').first().boundingBox(), page.locator('button[type=submit]').boundingBox()])
  await page.screenshot({ path: path.join(DIR, '07_toxic.png'), clip: { x: c!.x, y: a!.y - 10, width: c!.width, height: sb!.y + sb!.height + 14 - (a!.y - 10) } })

  // 08 가족 — 강아지 「가족」 화면의 초대 코드 칸 (2026-12-08 내 정보에서 옮김)
  await page.goto(`/dogs/${dogId}/family`)
  await shot(cardWith(page, '초대 코드'), '08_family')

  // 10 음식 관리
  await page.goto(`/foods/manage?dog=${dogId}`)
  await expect(page.getByRole('list', { name: '등록한 음식 목록', exact: true })).toBeVisible() // 「가족이 등록한 음식 목록」과 이름이 겹친다
  await shot(page.locator('.foods-card').first(), '10_foods') // 첫 카드 = 내가 등록한 음식 (둘째는 「우리 강아지가 먹는 다른 음식」)

  // 12 수치 고치기
  await page.goto(`/foods/scan?edit=mine-a&dog=${dogId}`)
  await expect(page.getByRole('heading', { name: '숫자를 고쳐 주세요' })).toBeVisible()
  await shot(cardWith(page, '숫자를 고쳐 주세요'), '12_fix')
})

// 도움말 화면 자체 — 폰 전체 (확인용. to_webp.py 는 _ 로 시작하는 파일을 건너뛴다)
test('도움말 화면 전체', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', '폰 폭만')
  await openHelp(page)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: path.join(DIR, '_help_phone.png'), fullPage: true })
})
