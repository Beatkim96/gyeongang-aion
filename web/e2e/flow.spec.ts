import { expect, test, type Page } from '@playwright/test'
import { dailyKcalDetail } from '../../functions/src/shared/nutrition'
import { login, noSideScroll, openHelp, registerDog, reset, seedFood } from './helpers'

const LONG = '아주 긴 이름의 샘플 사료 어덜트 스몰브리드 그레인프리 연어와 고구마 레시피 대용량 12kg 리뉴얼판' // 60자 안팎

test.beforeEach(async () => {
  await reset()
  await seedFood('seed-a', { kind: 'feed', productName: '샘플 사료 어덜트', nameKey: '샘플사료어덜트', kcalPerKg: null, kcalEstimated: 3503, toxic: false, createdBy: 'seed' })
  await seedFood('seed-b', { kind: 'treat', productName: '샘플 간식 열량없음', nameKey: '샘플간식열량없음', kcalPerKg: null, toxic: false, createdBy: 'seed' })
  await seedFood('seed-c', { kind: 'feed', productName: '샘플 연어 포도씨유 사료', nameKey: '샘플연어포도씨유사료', kcalPerKg: 3800, toxic: false, createdBy: 'seed' })
  await seedFood('seed-d', { kind: 'feed', productName: '급여 사료 3500', nameKey: '급여사료3500', kcalPerKg: 3500, toxic: false, createdBy: 'seed' })
  await seedFood('seed-e', { kind: 'treat', productName: '급여 간식 3500', nameKey: '급여간식3500', kcalPerKg: 3500, toxic: false, createdBy: 'seed' })
  await seedFood('seed-long', { kind: 'feed', productName: LONG, nameKey: LONG.toLowerCase().replace(/[^a-z0-9가-힣]/g, ''), kcalPerKg: 3600, toxic: false, createdBy: 'seed' })
})

async function addProduct(page: Page, search: string, pick: string, grams: number) {
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.waitForURL(/records\/new/)
  await page.getByLabel(/제품 검색/).fill(search)
  await page.getByRole('button', { name: pick, exact: true }).click()
  await page.getByLabel(/준 양/).fill(String(grams))
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
}

async function addHuman(page: Page, name: string, grams: number) {
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.waitForURL(/records\/new/)
  await page.getByRole('button', { name: '사람 음식' }).click()
  await page.getByLabel('음식 이름').fill(name)
  await page.getByLabel(/준 양/).fill(String(grams))
  return page
}

test('처음 온 사람: 로그인 → 개 등록 → 빈 오늘 화면이 다음 할 일을 보여준다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일')
  await registerDog(page, '보리')
  await expect(page.getByText('533').first()).toBeVisible() // 8kg · 중성화 · 성견 · 산책 60분
  await expect(page.getByText(/오늘 급여 기록이 없어요/)).toBeVisible()
  await expect(page.getByRole('link', { name: '식사 기록하기' }).first()).toBeVisible()
  await noSideScroll(page)
})

test('사료 기록: 추정 열량 · 열량 없는 제품 · 이름에 「포도」가 든 사료', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await addProduct(page, '샘플', '샘플 사료 어덜트', 45)          // 45g × 3503 = 158
  await addProduct(page, '샘플', '샘플 간식 열량없음', 10)        // 열량 모름
  await addProduct(page, '샘플', '샘플 연어 포도씨유 사료', 30)   // 30g × 3800 = 114 — 독성 경고가 뜨면 안 된다
  const main = page.locator('main')
  await expect(main).toContainText('158 kcal')
  await expect(main).toContainText('114 kcal')
  await expect(main).toContainText('열량 모름')
  await expect(main).toContainText('열량을 모르는 기록 1개')
  await expect(main).toContainText('272')                         // 158 + 114
  await expect(main).toContainText('테스터일')
  await expect(main.getByText('독성')).toHaveCount(0)
})

test('사람 음식: 독성 · 주의 · 목록 밖 — 경고가 먼저, 기록은 된다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await addHuman(page, '포도', 20)
  await expect(page.getByText(/독성/)).toBeVisible()
  await expect(page.getByText(/급성 신부전/)).toBeVisible()
  await expect(page.getByRole('button', { name: '그래도 기록하기' })).toBeVisible()
  await expect(page.locator('button[type=submit]')).toHaveClass(/btn-danger/)   // 독성만 빨강
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await addHuman(page, '닭뼈', 15)
  await expect(page.getByText(/주의/)).toBeVisible()
  await expect(page.locator('button[type=submit]')).not.toHaveClass(/btn-danger/)   // 주의는 빨강이 아니다
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await addHuman(page, '삶은 고구마', 25)
  await expect(page.getByText('확인되지 않음 — 수의사에게 문의하세요')).toBeVisible()
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  const main = page.locator('main')
  await expect(main).toContainText('포도'); await expect(main).toContainText('닭뼈'); await expect(main).toContainText('삶은 고구마')
  await expect(main).toContainText('열량을 모르는 기록 3개')
})

test('성분표: 사진 → 확인 폼 → 고치면 추정 다시 → 저장 → 바로 기록', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  let sentMime = ''
  await page.route('**/readLabel', async route => {
    sentMime = route.request().postDataJSON().data.mimeType
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: {
      productName: '시저 캔 쇠고기', brand: '시저', target: null, kind: null,
      crudeProtein: 6, crudeFat: 2, crudeFiber: 0.4, crudeAsh: 3, moisture: 88, calcium: 0.18, phosphorus: 0.19,
      kcalPerKg: 650, kcalUnitNote: '약 65Kcal / 100g', readable: true, kcalEstimated: null, carbEstimated: 0.6, existing: [],
      meta: { model: 'mock', fallback: false, inputTokens: 0, outputTokens: 0, ms: 0, costKrw: 0 } } }) })
  })
  // 12/5: 성분표 촬영은 「음식」 안의 「음식 등록하기」로 간다 (홈 버튼 · 메뉴 칸은 뺐다)
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '음식', exact: true }).click()
  await page.getByRole('link', { name: '음식 등록하기' }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') })
  await expect(page.getByLabel('제품 이름')).toHaveValue('시저 캔 쇠고기')
  expect(sentMime).toBe('image/jpeg')
  await page.getByLabel('조지방 (%)').fill('2.5')
  await page.getByLabel('열량 (kcal/kg)').fill('')
  // NRC 4단계식 (2026-10-30): NFE 0.1 · 총 59.75 · 건물 섬유 3.33% → 소화율 86.43% · 가소화 51.64 − 1.04×6 = 45.4 → 454 kcal/kg (예전 Atwater 426)
  await expect(page.locator('main')).toContainText('454')
  await expect(page.locator('main')).toContainText('추정')
  await expect(page.locator('main')).toContainText('국내 영양표준(국립축산과학원 2024)에 실린 NRC 식으로 계산')
  await page.getByLabel('종류').selectOption('feed')
  await page.getByRole('button', { name: '제품 저장' }).click()
  await page.getByRole('link', { name: '바로 기록하기' }).click()
  await page.getByLabel(/준 양/).fill('100')
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await expect(page.locator('main')).toContainText('시저 캔 쇠고기')
  await expect(page.locator('main')).toContainText('45 kcal')                 // 100 g × 454 kcal/kg (NRC 4단계식, 예전 43)
})

test('검색 결과 없음 → 성분표로 가는 길이 보이고, 긴 이름에도 화면이 안 밀린다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByLabel(/제품 검색/).fill('없는제품이름')
  await expect(page.getByRole('link', { name: /성분표를 찍어서/ })).toHaveAttribute('href', /from=record/)
  await page.getByLabel(/제품 검색/).fill('아주 긴')
  await page.getByRole('button', { name: LONG, exact: true }).click()
  await noSideScroll(page)
  await page.getByLabel(/준 양/).fill('50')
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await noSideScroll(page)
})

test('권장량을 크게 넘긴 날: 판정 없이 숫자만, 링은 넘치지 않는다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await addProduct(page, '샘플', '샘플 사료 어덜트', 2000)        // 2000g × 3503 = 7006 kcal
  const main = page.locator('main')
  // 사료통 아래 세 번째 칸이 「권장보다 더 6473 kcal」 로 바뀐다 (7006 − 533). 색은 포인트 색 그대로 — 빨강 아님
  const stats = page.getByRole('group', { name: '오늘 열량' })
  await expect(stats).toContainText('권장보다 더')
  await expect(stats).toContainText('6473 kcal')
  await expect(stats).not.toContainText('남은 열량')
  // 섭취율 숫자 색은 몇 % 든 포인트 색 하나, 강아지는 「통이 찼다」 그림까지만 (11/29 점검 H1 — 단계 색·누운 포즈 없음)
  const chipNum = page.locator('.jar-chip b')
  await expect(chipNum).toHaveText(/^\d{4}%$/)
  const accent = await page.evaluate(() => { const el = document.createElement('span'); el.style.color = 'var(--accent)'; document.body.append(el); const c = getComputedStyle(el).color; el.remove(); return c })
  await expect(chipNum).toHaveCSS('color', accent)
  await expect(page.locator('.jar-dog')).toHaveAttribute('data-band', 'full')
  // 판정 문장 검사 — 12/5 홈 바로가기 줄(「위험 식품」 링크)이 「음식」으로 가서 이제 뺄 것이 없다
  const sentences = await main.innerText()
  expect(sentences).not.toMatch(/비만|과식|위험|조심/)
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '533')
  await noSideScroll(page)
})

test('메뉴의 「기록」으로 바로 들어와도(개를 안 고름) 첫 번째 개로 기록된다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await page.goto('/records/new')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('보리')
  await page.getByLabel(/제품 검색/).fill('샘플')
  await page.getByRole('button', { name: '샘플 사료 어덜트', exact: true }).click()
  await page.getByLabel(/준 양/).fill('45')
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await expect(page.locator('main')).toContainText('158 kcal')
})

test('메뉴가 폰·PC 모두에서 화면 안에 보인다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  const nav = page.getByRole('navigation', { name: '메뉴' })
  await expect(nav).toBeVisible()
  // 등록 직후 오늘 화면이 한 번 다시 그려지며 메뉴가 잠깐 떨어졌다 붙는다 — 상자를 얻을 때까지 다시 잰다 (11/16 간헐 실패)
  let box: Awaited<ReturnType<typeof nav.boundingBox>> = null
  await expect(async () => { box = await nav.boundingBox(); expect(box, '메뉴 상자를 못 찾았다').not.toBeNull() }).toPass({ timeout: 5000 })
  const view = page.viewportSize()!
  expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.y).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(view.width + 1)
  expect(box!.y + box!.height).toBeLessThanOrEqual(view.height + 1)
  // 2026-12-05: 큰 주제 3칸(오늘 · 음식 · 건강). 도움말·내 정보는 오른쪽 위 「바로가기」 nav (폰·PC 같음). 「성분표」「기록」 칸은 없다
  for (const name of ['오늘', '음식', '건강']) await expect(nav.getByRole('link', { name, exact: true })).toBeVisible()
  await expect(nav.getByRole('link', { name: '오늘', exact: true })).toHaveAttribute('aria-current', 'page')
  const quick = page.getByRole('navigation', { name: '바로가기' })
  for (const name of ['도움말', '내 정보']) await expect(quick.getByRole('link', { name })).toBeVisible()
  await expect(nav.getByRole('link', { name: '도움말' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: '성분표' })).toHaveCount(0)
  await expect(nav.getByRole('link', { name: '기록', exact: true })).toHaveCount(0)
})

test('불편한 점 알려주기: 빈 글은 못 보내고, 보내면 고맙다는 말이 뜬다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  // 2026-11-04 개편: 버튼은 「내 정보」(/me) 에 있다
  await page.getByRole('navigation', { name: '바로가기' }).getByRole('link', { name: '내 정보' }).click()
  await expect(page).toHaveURL(/\/me/)
  await page.getByRole('button', { name: '불편한 점 알려주기' }).click()
  await expect(page.getByRole('button', { name: '보내기' })).toBeDisabled()
  await page.getByLabel('어디서 막혔나요?').fill('   ')
  await expect(page.getByRole('button', { name: '보내기' })).toBeDisabled()
  await page.getByLabel('어디서 막혔나요?').fill('g 을 몰라서 양을 못 넣었어요')
  await page.getByRole('button', { name: '보내기' }).click()
  await expect(page.getByText('고마워요. 잘 받았어요.')).toBeVisible()
})

test('방침 · 이용 안내 · 도움말은 로그인 없이 열리고, 로그인 화면에서 갈 수 있다', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('link', { name: '개인정보처리방침' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '개인정보처리방침' })).toBeVisible()
  await expect(page.getByText('성분표 사진은 저장하지 않습니다.').first()).toBeVisible() // 2절 · 8절 두 곳
  await expect(page.getByText(/Anthropic\(미국\)/).first()).toBeVisible()
  await page.goto('/terms')
  await expect(page.getByText('견강하게는 수의학적 진단 · 처방을 하지 않습니다.')).toBeVisible()
  await openHelp(page)
  await expect(page.getByRole('heading', { name: '성분표는 어떻게?' })).toBeVisible()
  await noSideScroll(page)
})

test('랜딩: 처음 온 사람에게 서비스가 뭔지 보이고, 폰에서 안 밀리고, 판정 문구가 없다', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: '견강하게' })).toBeVisible()
  await expect(page.getByText('봉투 한 장이면, 오늘 몇 kcal')).toBeVisible()
  await expect(page.getByRole('link', { name: /Google로 시작하기/ }).first()).toHaveAttribute('href', '/login')
  await expect(page.getByText('견강하게는 수의학적 진단이나 처방을 제공하지 않습니다.')).toBeVisible()
  await expect(page.locator('body')).not.toContainText(/자동 기록|통계|커뮤니티|비만|건강에 좋/)
  await noSideScroll(page)
})

test('로그인한 사람이 첫 화면에 오면 오늘로 간다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await page.goto('/')
  await page.waitForURL(/\/today/)
})

test('로그인한 사람이 도움말에 가면 「오늘로 돌아가기」가 보이고 누르면 오늘로 간다', async ({ page }) => {
  await login(page, 't2@example.com', '테스터이'); await registerDog(page, '콩이')
  await expect(page).toHaveURL(/\/today\?dog=/)
  await openHelp(page)
  // 로그인 확인이 끝난 뒤(= 「오늘로 돌아가기」가 보인 뒤)에 봐야 뜻이 있다 — 확인 중엔 둘 다 없다
  await expect(page.getByRole('link', { name: '오늘로 돌아가기' })).toBeVisible()
  await expect(page.getByRole('link', { name: '로그인' })).toHaveCount(0)
  await page.getByRole('link', { name: '오늘로 돌아가기' }).click()
  await page.waitForURL(/\/today/)
})

test('없는 주소는 안내 화면이 뜨고 처음으로 갈 수 있다', async ({ page }) => {
  await page.goto('/no-such-page')
  await expect(page.getByRole('heading', { name: '페이지를 찾을 수 없어요' })).toBeVisible()
  await page.getByRole('link', { name: '처음으로' }).click()
  await expect(page).toHaveURL(/\/$/)
  await noSideScroll(page)
})

test('밝게가 기본(기기가 어두운 모드여도) · 어둡게 보기는 고르면 새로고침 뒤에도 남는다 (11/16 저녁)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).not.toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: '어둡게 보기' }).first().click()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: '밝게 보기' }).first().click()
  await expect(html).not.toHaveAttribute('data-theme', 'dark')
  await noSideScroll(page)
})

test('하루 급여량: 사료를 고르면 권장 kcal 와 g 이 한 줄에, 간식에는 그 줄이 없다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByLabel(/제품 검색/).fill('급여')
  await page.getByRole('button', { name: '급여 사료 3500', exact: true }).click()
  const line = page.getByTestId('grams-line')
  await expect(line).toContainText('533 kcal')              // 8kg · 중성화 · 성견 · 산책 60분
  await expect(line).toContainText('152 g')                 // 533 ÷ 3500 × 1000 = 152.3
  await expect(page.getByText(/간식이나 다른 것을 주면 그만큼 줄어요/)).toBeVisible()
  await expect(page.getByText('봉투의 급여 안내와 다를 수 있고, 병원에서 정해 준 양이 있다면 그 양이 먼저예요')).toBeVisible()
  await page.getByRole('button', { name: '급여 간식 3500', exact: true }).click()
  await expect(page.getByTestId('grams-line')).toHaveCount(0)
  await expect(page.getByText(/간식이나 다른 것을 주면 그만큼 줄어요/)).toHaveCount(0)
  await noSideScroll(page)
})

test('위험 식품 목록: 고정 목록이 그대로 보이고, 이름을 적으면 경고가 뜨고, 중독량 숫자는 없다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  // 사람 음식 탭의 링크로 들어간다
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByRole('button', { name: '사람 음식' }).click()
  await page.getByRole('link', { name: '위험 식품 목록 보기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '위험 식품 목록' })).toBeVisible()
  const main = page.locator('main')
  await expect(main.getByRole('heading', { name: '포도·건포도' })).toBeVisible()
  await expect(main.getByRole('heading', { name: '뼈', exact: true })).toBeVisible()
  await expect(main.locator('.badge-toxic').first()).toBeVisible()
  await expect(main.locator('.badge-caution').first()).toBeVisible()
  await expect(main).toContainText('목록에 없다고 먹여도 된다는 뜻은 아니에요.')
  await expect(main).not.toContainText(/\d\s*(mg|g\/kg)|\bmg\b|g\/kg/i)
  await noSideScroll(page)
  await page.getByLabel('음식 이름으로 찾기').fill('건포도 쿠키')
  await expect(main.locator('.warn-toxic')).toContainText('급성 신부전')
  await noSideScroll(page)
})

test('자주 주는 것: 기록하면 자동으로 생기고, 누르면 마지막 양이 채워진다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await expect(page.getByText('음식 관리에서 직접 추가하거나, 기록을 남기면 여기에 생겨요.')).toBeVisible()
  await addProduct(page, '샘플', '샘플 사료 어덜트', 45)
  const quick = page.locator('.frequent-foods').getByRole('link', { name: '샘플 사료 어덜트 45 g', exact: true })
  await expect(quick).toBeVisible()          // 접지 않고 바로 보인다
  await noSideScroll(page)
  await quick.click()
  await expect(page.getByLabel(/준 양/)).toHaveValue('45')
  await expect(page).toHaveURL(/\/records\/new/)  // 바로 저장하지 않는다
  await page.goBack()
  await page.getByRole('link', { name: '직접 추가', exact: true }).click()
  await expect(page).toHaveURL(/\/foods\/manage\?dog=/)
  for (const bad of ['abc', '0', '-5', '5001']) {
    await page.goto(`/records/new?amount=${bad}`)
    await expect(page.getByLabel(/준 양/)).toHaveValue('')
  }
})

test('음식 관리에서 직접 고른 것은 사람 음식이어도 앞에 오고, 숨기면 사라진다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await addHuman(page, '삶은 고구마', 25)
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await expect(page.locator('main')).toContainText('삶은 고구마')
  const frequent = page.locator('.frequent-foods')
  // 사람 음식은 자동으로는 안 들어온다 (위험 식품이 버튼 한 번으로 기록되지 않게)
  await expect(frequent.getByRole('link', { name: /삶은 고구마/ })).toHaveCount(0)
  await page.getByRole('link', { name: '직접 추가', exact: true }).click()
  await page.getByRole('button', { name: '삶은 고구마 자주 주는 것에 추가', exact: true }).click()
  await expect(page.getByRole('button', { name: '삶은 고구마 자주 주는 것에서 빼기', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: '오늘', exact: true }).click()
  await frequent.getByRole('link', { name: '삶은 고구마 25 g', exact: true }).click()
  await expect(page.getByLabel('음식 이름')).toHaveValue('삶은 고구마')
  await expect(page.getByLabel(/준 양/)).toHaveValue('25')
  await page.getByRole('link', { name: '음식', exact: true }).click()
  await page.getByRole('button', { name: '삶은 고구마 숨기기', exact: true }).click()
  await page.getByRole('button', { name: '숨기기 확인', exact: true }).click()
  await expect(page.getByText('아직 등록한 음식이 없어요.')).toBeVisible()
  // 숨긴 음식은 아래 「숨긴 음식」에서 다시 보이게 할 수 있다
  await page.getByText('숨긴 음식 (1)').click()
  await expect(page.getByRole('button', { name: '삶은 고구마 다시 보이기', exact: true })).toBeVisible()
  await page.getByRole('link', { name: '오늘', exact: true }).click()
  await expect(page.getByText('음식 관리에서 직접 추가하거나, 기록을 남기면 여기에 생겨요.')).toBeVisible()
  await expect(page.locator('.feed')).toContainText('삶은 고구마')   // 지난 기록은 그대로
})

test('음식 관리 6개부터 스크롤하고 사진 등록의 기존 제품을 내 목록에서 숨길 수 있다', async ({ page, request }) => {
  await login(page, 'foods@example.com', '음식관리'); await registerDog(page, '보리')
  await addHuman(page, '관리 테스트', 10)
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  const response = await request.get('http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents/foods', { headers: { Authorization: 'Bearer owner' } })
  expect(response.ok()).toBeTruthy()
  const documents = (await response.json()).documents as { name: string; fields: Record<string, { stringValue: string }> }[]
  const own = documents.find(d => d.fields.productName.stringValue === '관리 테스트')!
  const uid = own.fields.createdBy.stringValue
  for (let i = 0; i < 5; i++) await seedFood(`managed-${i}`, { kind: 'feed', productName: `관리 사료 ${i}`, nameKey: `관리사료${i}`, kcalPerKg: 3500, toxic: false, createdBy: uid })
  await page.getByRole('link', { name: '직접 추가', exact: true }).click()
  const list = page.getByRole('list', { name: '등록한 음식 목록' })
  await expect(list.getByRole('listitem')).toHaveCount(6)
  expect(await list.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true)
  await noSideScroll(page)
  await page.getByLabel('등록한 음식 검색').fill('관리 테스트')
  await expect(list.getByRole('listitem')).toHaveCount(1)
  expect(await list.evaluate(el => el.scrollHeight === el.clientHeight)).toBe(true)
  await page.route('**/readLabel', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: {
    productName: '관리 사료 4', brand: null, target: null, kind: 'feed', readable: true, kcalPerKg: 3500,
    existing: [{ foodId: 'managed-4', productName: '관리 사료 4', brand: null, kind: 'feed', kcalPerKg: 3500, kcalEstimated: null, createdBy: uid }],
  } }) }))
  await page.getByRole('link', { name: '음식 등록하기', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') })
  await page.getByRole('button', { name: '관리 사료 4 숨기기', exact: true }).click()
  await page.getByRole('button', { name: '숨기기 확인', exact: true }).click()
  await expect(page.getByRole('heading', { name: '이미 등록된 제품이에요 — 이 값 쓸까요?' })).toHaveCount(0)
  await expect(page.getByLabel('제품 이름')).toHaveValue('관리 사료 4')
  // 서버는 공용 후보를 계속 돌려준다 — 새로고침해도 내 숨김 목록으로 걸러야 한다.
  await page.reload()
  await page.locator('input[type=file]').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') })
  await expect(page.getByLabel('제품 이름')).toHaveValue('관리 사료 4')
  await expect(page.getByRole('heading', { name: '이미 등록된 제품이에요 — 이 값 쓸까요?' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '관리 사료 4 숨기기', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: '음식', exact: true }).click()
  await expect(page.getByRole('list', { name: '등록한 음식 목록' }).getByRole('listitem')).toHaveCount(5)
})

test('개 정보 고치기: 체중을 고치면 하루 권장이 새 값으로 바뀌고, 남의 강아지 주소는 못 연다', async ({ page, browser, baseURL }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await page.goto('/dogs')
  await expect(page.locator('main')).toContainText('533 kcal')
  await page.getByRole('link', { name: '정보 고치기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '보리 정보 고치기' })).toBeVisible()
  const editUrl = page.url()
  // 지금 값이 채워져 있다
  await expect(page.locator('input[name=name]')).toHaveValue('보리')
  await expect(page.locator('input[name=weightKg]')).toHaveValue('8')
  await expect(page.locator('input[name=birthYm]')).toHaveValue('2021-03')
  await expect(page.locator('input[name=neutered]')).toBeChecked()
  await expect(page.locator('input[name=walkMinPerDay]')).toHaveValue('60')
  await noSideScroll(page)
  // 2세 미만으로 바꾸면 견종이 필수가 된다
  const young = new Date(); young.setMonth(young.getMonth() - 3)
  await page.locator('input[name=birthYm]').fill(`${young.getFullYear()}-${String(young.getMonth() + 1).padStart(2, '0')}`)
  await page.getByRole('button', { name: '저장' }).click()
  expect(await page.locator('input[name=breed]').evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true)
  await expect(page).toHaveURL(/\/edit/)
  await page.locator('input[name=birthYm]').fill('2021-03')
  await page.locator('input[name=weightKg]').fill('16')
  await page.getByRole('button', { name: '저장' }).click()
  await page.waitForURL(/\/dogs\?dog=/)
  const expected = dailyKcalDetail({ birthYm: '2021-03', weightKg: 16, neutered: true, walkMinPerDay: 60 }).kcal
  expect(expected).not.toBe(533)
  await expect(page.locator('main')).toContainText(`${expected} kcal`)
  await expect(page.locator('main')).not.toContainText('533 kcal')
  // 다른 계정은 이 주소로 못 연다
  const other = await browser.newContext({ baseURL })
  const page2 = await other.newPage()
  await login(page2, 't2@example.com', '테스터이')
  await page2.goto(new URL(editUrl).pathname)
  await expect(page2.getByText('강아지를 찾을 수 없어요')).toBeVisible()
  await expect(page2.getByRole('link', { name: '건강으로 가기' })).toHaveAttribute('href', '/dogs')
  await other.close()
})

test('새 화면(위험 식품 목록 · 개 정보 고치기)이 옆으로 안 밀린다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await page.goto('/foods/toxic'); await expect(page.getByRole('heading', { level: 1, name: '위험 식품 목록' })).toBeVisible()
  await noSideScroll(page)
  await page.goto('/dogs'); await page.getByRole('link', { name: '정보 고치기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '보리 정보 고치기' })).toBeVisible()
  await noSideScroll(page)
})

test('도움말에서도 위험 식품 목록으로 갈 수 있다', async ({ page }) => {
  await login(page, 't1@example.com', '테스터일'); await registerDog(page, '보리')
  await openHelp(page)
  await page.getByRole('link', { name: '위험 식품 목록 보기' }).click()
  await expect(page).toHaveURL(/\/foods\/toxic/)
})


test('내가 숨긴 공용 제품도 다른 사용자의 검색에는 그대로 나온다', async ({ page, request }) => {
  await seedFood('shared-1', { kind: 'feed', productName: '공용 사료', nameKey: '공용사료', kcalPerKg: 3500, toxic: false, createdBy: 'seed' })
  await login(page, 'hider@example.com', '숨긴사람'); await registerDog(page, '보리')
  // 숨긴 사람의 users 문서에 hiddenFoodIds 를 적는다 (화면의 「숨기기」가 하는 것과 같은 값). 규칙을 건너뛰는 관리자 표시로
  const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
  const users = (await (await request.get(`${FS}/users`, { headers: { Authorization: 'Bearer owner' } })).json()).documents as { name: string; fields: Record<string, { stringValue?: string }> }[]
  const me = users.find(u => u.fields.displayName?.stringValue === '숨긴사람')!
  const res = await request.patch(`${me.name.replace(/^projects/, 'http://127.0.0.1:8085/v1/projects')}?updateMask.fieldPaths=hiddenFoodIds`, {
    headers: { Authorization: 'Bearer owner' }, data: { fields: { hiddenFoodIds: { arrayValue: { values: [{ stringValue: 'shared-1' }] } } } },
  })
  expect(res.ok()).toBeTruthy()
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByLabel(/제품 검색/).fill('공용')
  await expect(page.getByText('검색 결과가 없어요.')).toBeVisible()
  await expect(page.getByRole('button', { name: '공용 사료', exact: true })).toHaveCount(0)
  // 로그아웃 버튼은 「내 정보」(/me) 에 있다 (2026-11-04 개편)
  await page.getByRole('navigation', { name: '바로가기' }).getByRole('link', { name: '내 정보' }).click()
  await page.getByRole('button', { name: '로그아웃' }).click()
  // 로그아웃하면 /login 으로 가면서 「돌아갈 곳 = /me」가 남는다. 다음 사람은 홈에서 시작하게 /today 로 먼저 간다 (→ 다시 /login, 돌아갈 곳 = /today)
  await page.waitForURL(/\/login/)
  await page.goto('/today')
  await page.waitForURL(/\/login/)
  // 로그아웃이 끝나 로그인 화면으로 넘어간 뒤에 다음 로그인을 시작한다 — 안 그러면 /login 이 아직 로그인된 상태라 바로 튕겨 팝업이 안 뜬다
  await expect(page).toHaveURL(/\/login/)
  await login(page, 'other@example.com', '다른사람'); await registerDog(page, '콩이')
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByLabel(/제품 검색/).fill('공용')
  await expect(page.getByRole('button', { name: '공용 사료', exact: true })).toBeVisible()
})

test('2026-10-18 점검 — 강아지 2마리: 메뉴를 돌아다녀도 고른 강아지가 유지된다', async ({ page }) => {
  await login(page, 'two@example.com', '둘키움'); await registerDog(page, '보리')
  await page.goto('/dogs/new'); await registerDog(page, '콩이')
  // 2026-11-04 개편: 홈 h1 은 사람 인사라, 고른 강아지는 그 아래 「{이름}의 오늘」 줄로 본다
  await expect(page.getByText(/콩이의 오늘/)).toBeVisible()
  const nav = page.getByRole('navigation', { name: '메뉴' })
  await nav.getByRole('link', { name: '음식', exact: true }).click()
  await nav.getByRole('link', { name: '오늘', exact: true }).click()
  await expect(page.getByText(/콩이의 오늘/)).toBeVisible()
  // 강아지 카드의 › → 강아지 정보 (고른 강아지를 들고 간다)
  await page.getByRole('link', { name: '강아지 정보' }).click()
  await expect(page).toHaveURL(/\/dogs\?dog=/)
  await page.getByRole('navigation', { name: '바로가기' }).getByRole('link', { name: '도움말' }).click()
  await page.getByRole('link', { name: '오늘로 돌아가기' }).click()
  await expect(page.getByText(/콩이의 오늘/)).toBeVisible()
  await page.getByRole('link', { name: '식사 기록하기' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('콩이')
})

test('2026-10-18 점검 — 기록의 제품 문서가 없어도 그 줄만 「알 수 없는 제품」이고 나머지 합계는 그대로', async ({ page, request }) => {
  await login(page, 'gone@example.com', '없는제품'); await registerDog(page, '보리')
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByLabel(/제품 검색/).fill('급여')
  await page.getByRole('button', { name: '급여 사료 3500', exact: true }).click()
  await page.getByLabel(/준 양/).fill('100')
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await expect(page.locator('main')).toContainText('350 kcal')
  const dogId = new URL(page.url()).searchParams.get('dog')!
  const res = await request.post(`http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents/dogs/${dogId}/records`, {
    headers: { Authorization: 'Bearer owner' },
    data: { fields: { by: { stringValue: 'someone' }, foodId: { stringValue: 'no-such-food' }, amountG: { integerValue: '50' }, at: { timestampValue: new Date().toISOString() } } },
  })
  expect(res.ok()).toBeTruthy()
  await expect(page.locator('main')).toContainText('알 수 없는 제품')
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '350 / 533 kcal')
  await expect(page.locator('main')).toContainText('열량을 모르는 기록 1개')
})

test('도움말 — 참고 사진이 실제로 불러와지고, 폰에서 옆으로 안 밀린다', async ({ page }) => {
  await openHelp(page)
  const imgs = page.locator('.help-fig img')
  await expect(imgs).toHaveCount(14) // 문답 11개에 14장 (음식 관리 사진은 두 문답이 같이 씀) — 2026-11-05 개편 화면으로 다시 찍음
  for (const img of await imgs.all()) {
    await img.scrollIntoViewIfNeeded()
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
  }
  await expect(page.getByRole('heading', { name: '「자주 주는 것」은?' })).toBeVisible() // 질문은 짧게 (11/5 멘토링 피드백)
  await noSideScroll(page)
})

test('2026-10-20 — 틀린 성분표 숫자로 저장한 제품을 고치면, 그 제품으로 남긴 기록의 열량도 새 숫자로 바뀐다', async ({ page }) => {
  await login(page, 'fixfood@example.com', '고치는사람'); await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  // AI 가 열량을 3500 이 아니라 5300 으로 잘못 읽었다고 치고 그대로 저장
  await page.route('**/readLabel', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: {
    productName: '고칠 사료', brand: null, target: null, kind: 'feed', readable: true,
    crudeProtein: 26, crudeFat: 15, crudeFiber: 4.5, crudeAsh: 8, moisture: 10, kcalPerKg: 5300, existing: [],
  } }) }))
  await page.goto(`/foods/scan?dog=${dog}`)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  await page.locator('input[type=file]').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByLabel('열량 (kcal/kg)')).toHaveValue('5300')
  await page.getByRole('button', { name: '제품 저장' }).click()
  await page.getByRole('link', { name: '바로 기록하기' }).click()
  await page.getByLabel(/준 양/).fill('100')
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await expect(page.locator('main')).toContainText('530 kcal')
  // 음식 관리 → 수치 고치기: 처음부터 다시 찍으면 폼이 새로 채워지고, 고친 숫자로 저장
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '음식', exact: true }).click()
  await page.getByRole('link', { name: '고칠 사료 수치 고치기' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('제품 수치 고치기')
  await expect(page.getByLabel('열량 (kcal/kg)')).toHaveValue('5300')
  await page.unroute('**/readLabel')
  await page.route('**/readLabel', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: {
    productName: null, brand: null, target: null, kind: 'feed', readable: true,
    crudeProtein: 26, crudeFat: 15, crudeFiber: 4.5, crudeAsh: 8, moisture: 10, kcalPerKg: 3500, existing: [],
  } }) }))
  await page.locator('input[type=file]').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByLabel('열량 (kcal/kg)')).toHaveValue('3500')
  await expect(page.getByLabel('제품 이름')).toHaveValue('고칠 사료')   // AI 가 이름을 못 읽어도 원래 이름을 지킨다
  await page.getByRole('button', { name: '고친 숫자 저장' }).click()
  await expect(page.getByText('제품 숫자를 고쳤어요')).toBeVisible()
  await page.getByRole('link', { name: '오늘 보기' }).click()
  await expect(page.locator('main')).toContainText('350 kcal')
  await expect(page.locator('main')).not.toContainText('530 kcal')
})

test('2026-10-20 — 남이 등록한 공용 제품은 고칠 수 없다고 알려 준다', async ({ page }) => {
  await login(page, 'notmine@example.com', '남의제품'); await registerDog(page, '보리')
  await page.goto('/foods/scan?edit=seed-d')
  await expect(page.getByText('직접 등록한 제품만 고칠 수 있어요.')).toBeVisible()
  await expect(page.getByRole('button', { name: '고친 숫자 저장' })).toHaveCount(0)
})

test('2026-11-19 — 직접 남긴 기록은 「잘못 기록했어요」로 아예 지운다 (목록에서도 사라짐)', async ({ page }) => {
  await login(page, 'undo@example.com', '취소하는사람'); await registerDog(page, '보리')
  await addProduct(page, '급여', '급여 사료 3500', 100)
  // 사료통(progressbar)의 값 글자 = 「먹은 / 권장 kcal」 (2026-11-04 개편 — 예전 h2 「권장 533 kcal 중 350 kcal」 자리)
  const jar = page.getByRole('progressbar')
  await expect(jar).toHaveAttribute('aria-valuetext', '350 / 533 kcal')
  page.once('dialog', d => d.accept())
  await page.getByRole('button', { name: '급여 사료 3500 잘못 기록했어요' }).click()
  await expect(jar).toHaveAttribute('aria-valuetext', '0 / 533 kcal')
  await expect(page.getByText('급여 사료 3500', { exact: true })).toHaveCount(0)  // 목록에서도 사라진다
  await expect(page.locator('main')).toContainText('오늘 급여 기록이 없어요')
})
