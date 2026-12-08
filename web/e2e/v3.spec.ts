// 기능 3차 (2026-10-28 설계 docs/superpowers/specs/2026-10-28-v3-features-design.md) — 기능마다 폰·PC 로 돈다.
// 🔴 판정·추천 문구가 없는지도 같이 본다 (숫자와 사실만).
import { expect, request, test, type Page } from '@playwright/test'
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
const JUDGE = /좋아요|많이 먹었|적게 먹었|살쪘|비만|추천|안전|괜찮아요/

test.beforeEach(async () => { await reset() })

test('성별: 등록 때 고르고, 정보 고치기로 바꾸거나 지우고, 우리 강아지에 보인다', async ({ page }) => {
  await login(page, 'sex@example.com', '성별')
  await page.waitForURL(/\/dogs\/new/)
  await expect(page.getByLabel('성별 (선택)')).toHaveValue('')
  await page.locator('input[name=name]').fill('보리')
  await page.locator('input[name=weightKg]').fill('8')
  await page.locator('input[name=birthYm]').fill('2021-03')
  await page.locator('input[name=neutered]').check()
  await page.locator('input[name=walkMinPerDay]').fill('60')
  await page.getByLabel('성별 (선택)').selectOption({ label: '암컷' })
  await page.getByRole('button', { name: /등록/ }).click()
  await page.waitForURL(/\/today/)
  const dogId = dogIdOf(page)
  expect((await getDocJson(`dogs/${dogId}`))!.fields.sex).toEqual(str('female'))
  await page.goto('/dogs')
  await expect(page.getByLabel('성별')).toHaveText('암컷')
  await page.getByRole('link', { name: '정보 고치기' }).click()
  await expect(page.getByLabel('성별 (선택)')).toHaveValue('female')
  await noSideScroll(page)
  await page.getByLabel('성별 (선택)').selectOption({ label: '수컷' })
  await page.getByRole('button', { name: '저장' }).click()
  await page.waitForURL(/\/dogs\?dog=/)
  await expect(page.getByLabel('성별')).toHaveText('수컷')
  await page.getByRole('link', { name: '정보 고치기' }).click()
  await page.getByLabel('성별 (선택)').selectOption({ label: '고르지 않음' })
  await page.getByRole('button', { name: '저장' }).click()
  await page.waitForURL(/\/dogs\?dog=/)
  await expect(page.getByLabel('성별')).toHaveCount(0)
  expect((await getDocJson(`dogs/${dogId}`))!.fields.sex).toBeUndefined()
  // 성별은 계산에 안 쓴다 — 하루 권장은 그대로
  await expect(page.locator('main')).toContainText('533 kcal')
})

test('산책 기록: 오늘 화면에서 분을 남기면 목록·합계, 이번 주에 날마다 합계 — 권장 열량은 그대로', async ({ page }) => {
  await login(page, 'walk@example.com', '산책러'); await registerDog(page, '보리')
  const dogId = dogIdOf(page)
  const main = page.locator('main')
  await expect(main).toContainText('오늘 산책 0분')
  await expect(main).toContainText('오늘 산책 기록이 없어요.')
  await page.getByRole('button', { name: '산책 기록' }).click()
  const form = page.getByRole('form', { name: '산책 기록' })
  await form.getByLabel('산책 시간 (분)').fill('0')
  await expect(form.getByRole('button', { name: '산책 저장' })).toBeDisabled()
  await form.getByLabel('산책 시간 (분)').fill('601')
  await expect(form.getByRole('button', { name: '산책 저장' })).toBeDisabled()
  await form.getByLabel('산책 시간 (분)').fill('25')
  await form.getByRole('button', { name: '산책 저장' }).click()
  const list = page.getByRole('list', { name: '오늘 산책 목록' }).getByRole('listitem')
  await expect(list).toHaveCount(1)
  await expect(list.first()).toContainText('25분')
  await expect(list.first()).toContainText('산책러')
  await page.getByRole('button', { name: '산책 기록' }).click()
  await page.getByLabel('산책 시간 (분)').fill('15')
  await page.getByRole('button', { name: '산책 저장' }).click()
  await expect(list).toHaveCount(2)
  await expect(main).toContainText('오늘 산책 40분')
  // 권장 열량은 개 정보의 하루 산책 시간(60분)으로 — 산책 기록과 상관없이 533 kcal
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '533')
  await expect(main).not.toContainText(JUDGE)
  await expect(main).not.toContainText(/부족|많이 걸|적게 걸/)
  await noSideScroll(page)
  // 어제 · 8일 전 산책 (규칙을 건너뛰어 지난 시각으로)
  const day = 24 * 60 * 60 * 1000
  await put(`dogs/${dogId}/walks/w-yday`, { minutes: int(30), at: time(new Date(Date.now() - day)), by: str('uid-family') })
  await put(`dogs/${dogId}/walks/w-old`, { minutes: int(70), at: time(new Date(Date.now() - 8 * day)), by: str('uid-family') })
  await page.getByRole('link', { name: '이번 주 보기' }).click()
  await page.waitForURL(/\/stats/)
  const days = page.getByRole('list', { name: '날마다 산책' }).getByRole('listitem')
  await expect(days).toHaveCount(7)
  await expect(days.last()).toContainText('40분')
  await expect(days.nth(5)).toContainText('30분')
  await expect(page.getByRole('list', { name: '날마다 산책' })).not.toContainText('70분')
  await expect(main).not.toContainText(JUDGE)
  await noSideScroll(page)
})

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const IOS_TEXT = '사파리 아래쪽 공유 버튼을 누른 뒤 「홈 화면에 추가」를 고르세요.'

test('PWA: 매니페스트 · 아이콘 · 서비스 워커 파일이 있다', async ({ page }) => {
  const res = await page.request.get('/manifest.webmanifest')
  expect(res.ok()).toBeTruthy()
  const manifest = await res.json()
  expect(manifest).toMatchObject({ name: '견강하게', start_url: '/today', display: 'standalone' })
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok(), icon.src).toBeTruthy()
  expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true)
  expect((await page.request.get('/icons/apple-touch-icon-180.png')).ok()).toBeTruthy()
  const sw = await page.request.get('/firebase-messaging-sw.js')
  expect(sw.ok()).toBeTruthy()
  expect(await sw.text()).toContain("addEventListener('push'")
  await openHelp(page)
  // 오프라인 기능(2026-11-29)은 빌드 결과물에서만 켜진다 — 개발 서버·e2e 에서는 등록하지 않는다 (load 뒤 3초에 등록하므로 그보다 길게 본다). 실제 동작은 test:offline
  await page.waitForTimeout(4000)
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0)
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href', '/manifest.webmanifest')
})

test('설치 안내: 브라우저가 설치 이벤트를 주면 「홈 화면에 추가」 버튼, 누르면 설치 창을 부른다', async ({ page }) => {
  await login(page, 'install@example.com', '설치'); await registerDog(page, '보리')
  // 홈 화면에 추가 안내는 「내 정보」(/me) 에 있다 (2026-11-04 개편)
  await page.getByRole('navigation', { name: '바로가기' }).getByRole('link', { name: '내 정보' }).click()
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void> }
    e.prompt = () => { (window as unknown as { prompted: boolean }).prompted = true; return Promise.resolve() }
    window.dispatchEvent(e)
  })
  const hint = page.getByRole('group', { name: '홈 화면에 추가' })
  await expect(hint).toBeVisible()
  await hint.getByRole('button', { name: '홈 화면에 추가' }).click()
  expect(await page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true)
  await expect(hint).toHaveCount(0) // 한 번 쓴 이벤트는 다시 못 쓴다
  await noSideScroll(page)
})

test('설치 안내: 아이폰 사파리는 공유 → 홈 화면에 추가 글, 이미 설치했거나 카톡 안이면 안 보인다', async ({ browser, baseURL }) => {
  const iphone = await browser.newContext({ baseURL, userAgent: IPHONE_UA, viewport: { width: 390, height: 844 } })
  const p1 = await iphone.newPage()
  await openHelp(p1)
  await expect(p1.getByText(IOS_TEXT)).toBeVisible()
  await expect(p1.getByRole('button', { name: '홈 화면에 추가' })).toHaveCount(0)
  await noSideScroll(p1)
  await iphone.close()
  const installed = await browser.newContext({ baseURL, userAgent: IPHONE_UA })
  await installed.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
  const p2 = await installed.newPage()
  await openHelp(p2)
  await expect(p2.getByRole('heading', { name: '홈 화면에 추가는?' })).toBeVisible()
  await expect(p2.getByText(IOS_TEXT)).toHaveCount(0)
  await installed.close()
  const kakao = await browser.newContext({ baseURL, userAgent: `${IPHONE_UA} KAKAOTALK 10.8.0` })
  const p3 = await kakao.newPage()
  await openHelp(p3)
  await expect(p3.getByRole('heading', { name: '홈 화면에 추가는?' })).toBeVisible()
  await expect(p3.getByText(IOS_TEXT)).toHaveCount(0)
  await kakao.close()
})

test('가족 알림: 차단돼 있으면 설정 안내 · 혼자면 「알림 받기」 보통 버튼, 가족이 2명 이상이면 강조', async ({ page }) => {
  await login(page, 'push@example.com', '알림'); await registerDog(page, '보리')
  const dogId = dogIdOf(page)
  // 가족 알림은 「내 정보」(/me) 에 있다 (2026-11-04 개편)
  await page.getByRole('navigation', { name: '바로가기' }).getByRole('link', { name: '내 정보' }).click()
  const box = page.getByRole('group', { name: '가족 알림' })
  await expect(box).toContainText('가족이 사료 · 간식 · 사람 음식 · 산책을 기록하면 이 폰으로 알림이 와요.')
  // 헤드리스 브라우저 기본 = 알림 거부 → 켜는 버튼 대신 설정 안내
  await expect(box).toContainText('이 사이트의 알림이 차단돼 있어요.')
  await expect(box.getByRole('button', { name: '알림 받기' })).toHaveCount(0)
  // 알림을 허용한 브라우저 — 아직 이 기기 토큰이 없으니 「알림 받기」 (누르면 실제 FCM 서버로 가서 자동 시험에서는 누르지 않는다)
  // (헤드리스 크롬은 허용해도 Notification.permission 이 denied 로 남아서, 허용된 브라우저를 흉내 낸다)
  await page.addInitScript(() => Object.defineProperty(Notification, 'permission', { get: () => 'granted' }))
  await page.reload()
  await expect(box.getByRole('button', { name: '알림 받기' })).toHaveClass(/btn-secondary/)
  await expect(page.locator('main')).not.toContainText(JUDGE)
  await noSideScroll(page)
  // 가족 합류 (규칙을 건너뛰어 멤버를 더한다) → 강조
  const raw = await getDocJson(`dogs/${dogId}`)
  const uid = (raw!.fields.members as { arrayValue: { values: { stringValue: string }[] } }).arrayValue.values[0].stringValue
  await put(`dogs/${dogId}?updateMask.fieldPaths=members`, { members: { arrayValue: { values: [str(uid), str('uid-family')] } } })
  await page.reload()
  await expect(box.getByRole('button', { name: '알림 받기' })).toHaveClass(/btn-primary/)
})

test('가족 알림: 허용 답이 안 오면 단계를 보여 주고, 30초 뒤 멈춘 곳을 남긴다 (2026-12-02 「켜는 중…」 멈춤)', async ({ page }) => {
  await login(page, 'push-stuck@example.com', '멈춤'); await registerDog(page, '보리')
  // 허용 창이 안 뜨는 폰을 흉내 — 묻기는 영영 끝나지 않는다
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => 'default' })
    Notification.requestPermission = () => new Promise(() => {})
  })
  await page.goto('/me')
  const box = page.getByRole('group', { name: '가족 알림' })
  await page.clock.install()
  await box.getByRole('button', { name: '알림 받기' }).click()
  await expect(box.getByRole('button', { name: '허용을 기다리는 중…' })).toBeDisabled()
  await expect(box).toContainText('알림 허용 창이 뜨면 「허용」을 눌러 주세요.')
  await page.clock.fastForward(31_000)
  await expect(box).toContainText('알림 허용 답을 기다리다 멈췄어요.')
  await expect(box).toContainText('멈춘 곳: 1/4 알림 허용(시간 초과) · 알림 허용: 아직 안 정함')
  // 다시 누를 수 있다
  await expect(box.getByRole('button', { name: '알림 받기' })).toBeEnabled()
  await noSideScroll(page)
})

test('가족 알림: 아이폰 사파리 탭에서는 홈 화면에 추가 안내가 먼저', async ({ browser, baseURL }) => {
  const iphone = await browser.newContext({ baseURL, userAgent: IPHONE_UA, viewport: { width: 390, height: 844 } })
  const page = await iphone.newPage()
  await login(page, 'push-ios@example.com', '아이폰'); await registerDog(page, '보리')
  await page.goto('/me')
  const box = page.getByRole('group', { name: '가족 알림' })
  await expect(box).toContainText('아이폰은 홈 화면에 추가한 뒤')
  await expect(box.getByRole('button', { name: '알림 받기' })).toHaveCount(0)
  await expect(page.getByText(IOS_TEXT)).toBeVisible()
  await noSideScroll(page)
  await iphone.close()
})

test('제품 미리 등록: 공식 제품은 「제조사 표기」 + 출처 링크, 처방식은 뱃지와 한 줄(g 줄 대신), 같은 이름의 사용자 제품도 같이 보인다', async ({ page }) => {
  await seedFood('official_공식시험사료', { kind: 'feed', productName: '공식 시험 사료', nameKey: '공식시험사료', crudeProtein: 26, crudeFat: 14, kcalPerKg: 3600, toxic: false, createdBy: 'official', sourceUrl: 'https://maker.example.com/feed', sourceCheckedAt: '2026-10-28', prescription: false })
  await seedFood('official_공식시험처방', { kind: 'feed', productName: '공식 시험 처방', nameKey: '공식시험처방', crudeProtein: 18, crudeFat: 10, kcalPerKg: null, kcalEstimated: 3500, toxic: false, createdBy: 'official', sourceUrl: 'https://maker.example.com/vet', sourceCheckedAt: '2026-10-27', prescription: true })
  await seedFood('user-same', { kind: 'feed', productName: '공식 시험 사료', nameKey: '공식시험사료', kcalPerKg: 3400, toxic: false, createdBy: 'someone' })
  await login(page, 'official@example.com', '공식'); await registerDog(page, '보리')
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByLabel(/제품 검색/).fill('공식')
  const results = page.getByRole('region', { name: '음식 검색 결과' })
  await expect(results.getByRole('button', { name: '공식 시험 사료', exact: true })).toHaveCount(2) // 공식 · 사용자 둘 다
  await expect(results.getByRole('button', { name: '공식 시험 사료', exact: true }).filter({ hasText: '제조사 표기' })).toHaveCount(1)
  await expect(results.getByRole('button', { name: '공식 시험 처방', exact: true })).toContainText('처방식')
  // 공식 일반 사료: 출처 링크 · g 줄은 그대로
  await results.getByRole('button', { name: '공식 시험 사료', exact: true }).filter({ hasText: '제조사 표기' }).click()
  const source = page.getByRole('link', { name: '출처: 제조사 페이지 (2026-10-28 확인)' })
  await expect(source).toHaveAttribute('href', 'https://maker.example.com/feed')
  await expect(source).toHaveAttribute('target', '_blank')
  await expect(page.getByTestId('grams-line')).toBeVisible()
  // 처방식: 뱃지 + 한 줄, 「이 제품으로만 채우면」 줄은 없다. 질병 이름 없음
  await results.getByRole('button', { name: '공식 시험 처방', exact: true }).click()
  await expect(page.getByTestId('prescription-line')).toHaveText('수의사 처방에 따라 먹이는 사료예요. 양은 수의사 지시를 따르세요.')
  await expect(page.getByTestId('grams-line')).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText(/신장|요로|알레르기|비만|관절|피부|처방해|추천|인기|많이 사는/)
  await noSideScroll(page)
  // 기록은 공식 제품으로도 된다 (먹인 kcal 합계에 들어감)
  await page.getByLabel(/준 양/).fill('100')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  await expect(page.locator('main')).toContainText('350 kcal')
  // 조건으로 찾기: 뱃지 + 출처 링크, 이름순 그대로
  await page.goto('/foods/find')
  const list = page.getByRole('list', { name: '찾은 제품 목록' })
  await expect(list.getByRole('listitem').filter({ hasText: '제조사 표기' })).toHaveCount(2)
  await expect(list.getByRole('link', { name: '출처: 제조사 페이지 (2026-10-27 확인)' })).toHaveAttribute('href', 'https://maker.example.com/vet')
  await expect(list.getByRole('listitem').filter({ hasText: '공식 시험 처방' })).toContainText('처방식')
  await expect(page.locator('main')).not.toContainText(JUDGE)
  await noSideScroll(page)
})
