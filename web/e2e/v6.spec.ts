// 11/19 캡스톤 경진대회 — 예시 강아지 · 강아지 등록 제거
import { expect, request, test } from '@playwright/test'
import { login, noSideScroll, reset } from './helpers'

const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner' }

test.beforeEach(async () => { await reset() })

test('예시 강아지: 등록 화면에서 한 번에 시작, 계정마다 1마리 · 등록 제거로 내 목록에서 빠진다', async ({ page }) => {
  await login(page, 'sample@example.com', '처음'); await page.waitForURL(/\/dogs\/new/)
  const card = page.getByRole('group', { name: '예시 강아지' })
  await expect(card).toContainText('포메라니안 · 3살 · 수컷 · 중성화 · 4.5 kg')
  await noSideScroll(page)
  await card.getByRole('button', { name: '예시 강아지로 시작하기' }).click()
  await page.waitForURL(/\/today/)
  const main = page.locator('main')
  await expect(main).toContainText('포미 (예시)')
  await expect(main).toContainText('포메라니안')
  await expect(main).toContainText('4.5 kg')
  const dog = new URL(page.url()).searchParams.get('dog')!
  const raw = await (await (await request.newContext()).get(`${FS}/dogs/${dog}`, { headers: OWNER })).json()
  const uid: string = raw.fields.members.arrayValue.values[0].stringValue
  expect(raw.fields.sample.booleanValue).toBe(true)
  expect(raw.fields.sex.stringValue).toBe('male')
  expect(raw.fields.neutered.booleanValue).toBe(true)
  // 다시 눌러도 새로 안 생긴다 (같은 강아지로)
  await page.goto('/dogs/new')
  await page.getByRole('button', { name: '예시 강아지로 시작하기' }).click()
  await page.waitForURL(/\/today/)
  expect(new URL(page.url()).searchParams.get('dog')).toBe(dog)
  // 등록 제거 — 11/26 진기 결정: 혼자 쓰는 강아지(예시 포함)는 완전 삭제. 두 번 묻고 두 번째는 이름을 적어야 한다.
  // 서버 deleteDog 은 e2e 에뮬레이터에 없어서, 부른 값을 확인하고 지운 결과(개 문서·내 목록)를 흉내 낸다 — 실제 삭제는 functions test:family-emu
  let called: unknown = null
  await page.route('**/deleteDog', async route => {
    called = route.request().postDataJSON()
    const api = await request.newContext()
    await api.delete(`${FS}/dogs/${dog}`, { headers: OWNER })
    await api.patch(`${FS}/users/${uid}?updateMask.fieldPaths=dogs`, { headers: OWNER, data: { fields: { dogs: { arrayValue: { values: [] } } } } })
    await api.dispose()
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: { ok: true } }) })
  })
  await page.goto(`/dogs/${dog}/edit`)
  const leave = page.getByRole('group', { name: '강아지 등록 제거' })
  await leave.getByRole('button', { name: '강아지 등록 제거' }).click()
  await expect(leave).toContainText('완전히 지워져요')
  await leave.getByRole('button', { name: '계속' }).click()
  const remove = leave.getByRole('button', { name: '완전히 지우기' })
  await expect(remove).toBeDisabled()
  await leave.getByLabel('강아지 이름 확인').fill('포미')
  await expect(remove).toBeDisabled() // 이름이 다르면 안 눌린다
  await leave.getByLabel('강아지 이름 확인').fill('포미 (예시)')
  await remove.click()
  await page.waitForURL(/\/dogs$/)
  expect(called).toEqual({ data: { dogId: dog } })
  await expect(page.locator('main')).not.toContainText('포미 (예시)')
})

test('기존 유저: 홈 이름 옆 「+ 테스트 강아지」로 만들고, 테스트용 표시 · 버튼은 사라진다', async ({ page }) => {
  const { registerDog } = await import('./helpers')
  await login(page, 'old@example.com', '기존'); await registerDog(page, '보리')
  const btn = page.getByRole('button', { name: '+ 테스트 강아지' })
  await expect(btn).toBeVisible()
  await noSideScroll(page)
  await btn.click()
  await expect(page.locator('.dog-card')).toContainText('포미 (예시)')
  await expect(page.locator('.dog-card .sample-badge')).toHaveText('테스트용')
  await expect(btn).toHaveCount(0)
  await expect(page.locator('.dog-pick')).toContainText('보리')
  await noSideScroll(page)
})

// 11/19 영문·흔들림 실험 → 흔들린 사진이면 보내기 전에 묻는다 (막지는 않음)
test('흔들린 사진: 「사진이 흔들린 것 같아요」 → 다시 찍기 / 그대로 읽기', async ({ page }) => {
  const { registerDog } = await import('./helpers')
  await login(page, 'shake@example.com', '흔들'); await registerDog(page, '보리')
  let calls = 0
  await page.route('**/readLabel', route => { calls++; return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: {
    productName: '흔들린 사료', brand: null, target: null, kind: 'feed', readable: true,
    crudeProtein: 26, crudeFat: 15, crudeFiber: 4.5, crudeAsh: 8, moisture: 10, kcalPerKg: 3500, existing: [],
  } }) }) })
  await page.goto('/foods/scan')
  await expect(page.locator('.scan-quick-tips')).toContainText('흔들림 없이')
  // 가로 줄무늬 = 한 방향으로만 가장자리가 남은 사진 (흔들림과 같은 모양)
  const striped = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAAAAAByaaZbAAAAK0lEQVR42mOUYyANMDEMOg2Md4aBH0bjYTQeRuNhNB5G42E0HkbjYdD6AQD/4AYxMXFUZgAAAABJRU5ErkJggg==', 'base64')
  await page.locator('input[type=file]').setInputFiles({ name: 'shaky.png', mimeType: 'image/png', buffer: striped })
  const notice = page.getByRole('alert').filter({ hasText: '사진이 흔들린 것 같아요' })
  await expect(notice).toBeVisible()
  await noSideScroll(page)
  expect(calls).toBe(0) // 묻기 전엔 보내지 않는다
  await notice.getByRole('button', { name: '다시 찍기' }).click()
  await expect(notice).toHaveCount(0)
  await page.locator('input[type=file]').setInputFiles({ name: 'shaky.png', mimeType: 'image/png', buffer: striped })
  await page.getByRole('button', { name: '그대로 읽기' }).click()
  await expect(page.getByLabel('제품 이름')).toHaveValue('흔들린 사료')
  expect(calls).toBe(1)
})

// 11/19 진기 아이디어 — 「오늘의 한마디」: 폰은 홈 카드, PC 는 옆 메뉴 비숑 위 말풍선. 「오늘은 닫기」하면 새로고침해도 오늘은 안 보인다
test('오늘의 한마디: 하루 한 줄 · 오늘은 닫기', async ({ page }) => {
  const { registerDog } = await import('./helpers')
  await login(page, 'tip@example.com', '한마디'); await registerDog(page, '콩이')
  const tip = page.getByRole('complementary', { name: '오늘의 한마디' }).filter({ visible: true })
  await expect(tip).toHaveCount(1)
  const text = await tip.locator('.daily-tip-text').innerText()
  expect(text.length).toBeGreaterThan(5)
  await noSideScroll(page)
  await page.reload()
  await expect(tip.locator('.daily-tip-text')).toHaveText(text) // 같은 날은 같은 글
  // 오른쪽 위 새로고침 — 하루 5번, 누를 때마다 다른 글, 다 쓰면 잠김 · 새로고침해도 마지막 글 유지
  const seen = new Set([text])
  for (let i = 5; i >= 1; i--) {
    await tip.getByRole('button', { name: `다른 한마디 보기 (오늘 ${i}번 남음)` }).click()
    const t = await tip.locator('.daily-tip-text').innerText()
    expect(seen.has(t)).toBe(false); seen.add(t)
  }
  await expect(tip.getByRole('button', { name: '오늘은 다른 한마디를 다 봤어요' })).toBeDisabled()
  const last = await tip.locator('.daily-tip-text').innerText()
  await page.reload()
  await expect(tip.locator('.daily-tip-text')).toHaveText(last)
  await tip.getByRole('button', { name: '오늘은 닫기' }).click()
  await expect(tip).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.dog-card')).toContainText('콩이')
  await expect(tip).toHaveCount(0)
  // 닫은 날엔 비숑(PC 옆 메뉴 · 폰 한마디 카드)을 누르면 다시 나온다 — 그 뒤엔 비숑은 다시 그림
  await page.getByRole('button', { name: '오늘의 한마디 다시 보기' }).filter({ visible: true }).first().click()
  await expect(tip).toHaveCount(1)
  await expect(tip.locator('.daily-tip-text')).toHaveText(last)
  await expect(page.getByRole('button', { name: '오늘의 한마디 다시 보기' })).toHaveCount(0)
})
