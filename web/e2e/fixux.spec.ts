// 2026-11-29 점검(ux.md) 고친 것의 재현 시험 — B1 연결 끊김 · B2 하위 화면 메뉴 · B3 자주 주는 사람 음식 · B3-2 카톡 · B3-3 예방접종 날짜 ·
// B7 가족 목록 실시간 · B9 쉼표 · B19 틀린 주소 · 회원 탈퇴 화면. 서버 함수(deleteAccount)는 e2e 에뮬레이터에 없어서 응답을 흉내 낸다
import { expect, request, test, type Page } from '@playwright/test'
import { login, registerDog, reset } from './helpers'

const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner' }
const OFFLINE = /인터넷 연결이 끊겼어요/

test.beforeEach(async () => { await reset() })

async function uidOf(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const dbs = await indexedDB.databases()
    const name = dbs.find(d => d.name === 'firebaseLocalStorageDb')?.name
    if (!name) throw new Error('로그인 정보 없음')
    return new Promise<string>((resolve, reject) => {
      const open = indexedDB.open(name)
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const get = open.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll()
        get.onsuccess = () => resolve((get.result as { value: { uid?: string } }[]).find(r => r.value?.uid)!.value.uid!)
        get.onerror = () => reject(get.error)
      }
    })
  })
}
const strings = (xs: string[]) => ({ arrayValue: { values: xs.map(stringValue => ({ stringValue })) } })
async function patch(path: string, fields: Record<string, unknown>, mask?: string[]) {
  const api = await request.newContext()
  const q = mask ? `?${mask.map(m => `updateMask.fieldPaths=${m}`).join('&')}` : ''
  const res = await api.patch(`${FS}/${path}${q}`, { headers: OWNER, data: { fields } })
  expect(res.ok()).toBeTruthy()
  await api.dispose()
}
async function list(path: string): Promise<{ name: string; fields: Record<string, Record<string, unknown>> }[]> {
  const api = await request.newContext()
  const json = await (await api.get(`${FS}/${path}`, { headers: OWNER })).json()
  await api.dispose()
  return json.documents ?? []
}
// Firestore 에뮬레이터로 가는 요청만 막는다 (지하철 · 와이파이 끊김과 같은 상태 — 화면 파일·로그인은 그대로)
const blockFirestore = (page: Page) => page.route(/127\.0\.0\.1:8085/, route => route.abort())
async function unblockFirestore(page: Page) {
  await page.unroute(/127\.0\.0\.1:8085/)
  // Firestore 는 실패가 이어지면 다시 붙는 간격을 늘린다 — 브라우저의 「다시 연결됨」 신호로 바로 붙게
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
}

test('B1 연결이 끊긴 채 열면 — 등록 화면 말고 오늘 화면(저장된 강아지) + 안내, 풀리면 안내가 사라진다', async ({ page }) => {
  test.setTimeout(120_000)
  await login(page, 'off1@example.com', '보호자')
  await registerDog(page, '보리')
  await expect(page.locator('.dog-card')).toContainText('보리')
  await blockFirestore(page)
  await page.reload()
  await expect(page.getByText(OFFLINE).first()).toBeVisible({ timeout: 20_000 })
  await expect(page).toHaveURL(/\/today/)
  await expect(page.locator('.dog-card')).toContainText('보리') // 이 기기에 저장된 강아지 그대로
  await page.waitForTimeout(3000)
  await expect(page).not.toHaveURL(/\/dogs\/new/)
  await unblockFirestore(page)
  await expect(page.getByText(OFFLINE)).toHaveCount(0, { timeout: 60_000 })
  await expect(page.locator('.dog-card')).toContainText('보리')
})

test('B1 처음 쓰는 기기에서 연결이 끊겨 있어도 등록 화면으로 보내지 않는다 — 서버가 「0마리」라고 하면 그때', async ({ page }) => {
  test.setTimeout(120_000)
  await blockFirestore(page)
  await login(page, 'off2@example.com', '보호자')
  await expect(page).toHaveURL(/\/today/)
  await expect(page.getByText(OFFLINE).first()).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('main')).toContainText('이 기기에 저장된 강아지 정보가 아직 없어요')
  await page.waitForTimeout(3000)
  await expect(page).not.toHaveURL(/\/dogs\/new/)
  await unblockFirestore(page)
  await page.waitForURL(/\/dogs\/new/, { timeout: 60_000 }) // 서버가 확인해 준 0마리
})

test('B1 연결이 끊긴 동안 남긴 기록은 「연결되면 올라가요」 → 연결되면 서버에 올라간다', async ({ page, context }) => {
  test.setTimeout(120_000)
  await login(page, 'off3@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  // 기록 화면 조각을 먼저 받아 둔다 (끊긴 뒤엔 새 파일을 못 받는다)
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.waitForURL(/records\/new/)
  await page.getByRole('link', { name: '오늘', exact: true }).first().click()
  await page.waitForURL(/\/today/)
  await context.setOffline(true)
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByRole('button', { name: '사람 음식' }).click()
  await page.getByLabel('음식 이름').fill('삶은 고구마')
  await page.getByLabel(/준 양/).fill('25')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  await expect(page.getByText('연결되면 올라가요')).toBeVisible()
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByText('연결되면 올라가요')).toHaveCount(0, { timeout: 60_000 })
  await expect.poll(async () => (await list(`dogs/${dog}/records`)).length, { timeout: 30_000 }).toBe(1)
})

test('B2 둘째 강아지의 체중 화면에서 메뉴 「우리 강아지」 → 둘째 강아지 홈', async ({ page }) => {
  await login(page, 'b2nav@example.com', '보호자')
  await registerDog(page, '노견')
  await page.goto('/dogs/new')
  await registerDog(page, '콩이')
  const second = new URL(page.url()).searchParams.get('dog')!
  await page.goto(`/dogs/${second}/weight`)
  await page.getByRole('link', { name: '오늘', exact: true }).first().click()
  await expect(page).toHaveURL(new RegExp(`dog=${second}`))
  await expect(page.locator('.dog-card')).toContainText('콩이')
})

test('B19 주소의 강아지가 내 강아지가 아니면 실제로 보여 주는 강아지 id 로 주소를 바꾼다', async ({ page }) => {
  await login(page, 'b19@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  await page.goto('/today?dog=nobody-dog')
  await expect(page).toHaveURL(new RegExp(`dog=${dog}`))
})

test('B3 자주 주는 사람 음식(목록 품목)으로 다시 기록하면 같은 열량 · 같은 음식 문서', async ({ page }) => {
  await login(page, 'b3h@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByRole('button', { name: '사람 음식' }).click()
  await page.getByRole('button', { name: '과일', exact: true }).click()
  await page.getByRole('button', { name: '바나나(생것)', exact: true }).click()
  await page.getByLabel(/준 양/).fill('50')
  await expect(page.locator('.estimate')).toContainText('약 39 kcal')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  const [first] = await list(`dogs/${dog}/records`)
  const foodId = (first.fields.foodId as { stringValue: string }).stringValue
  // 「자주 주는 것」 버튼과 같은 주소 (?food= · amount)
  await page.goto(`/records/new?${new URLSearchParams({ dog, food: foodId, amount: '50' })}`)
  await expect(page.getByLabel('음식 이름')).toHaveValue('바나나(생것)')
  await expect(page.locator('.estimate')).toContainText('약 39 kcal')
  await expect(page.locator('main')).not.toContainText('목록에 없는 사람 음식은')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  const records = await list(`dogs/${dog}/records`)
  expect(records).toHaveLength(2)
  expect(new Set(records.map(r => (r.fields.foodId as { stringValue: string }).stringValue)).size).toBe(1) // 바나나 문서가 하나 더 생기지 않는다
  await expect(page.locator('main')).not.toContainText('열량 모름')
})

test('B9 양 칸의 「1,5」는 1.5 g (15 g 이 아니다), 0.05 g 은 안 된다', async ({ page }) => {
  await login(page, 'b9@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByRole('button', { name: '사람 음식' }).click()
  await page.getByLabel('음식 이름').fill('닭가슴살')
  await page.getByLabel(/준 양/).fill('0.05')
  await expect(page.locator('button[type=submit]')).toBeDisabled()
  await expect(page.locator('main')).toContainText('0.1 g 이상')
  await page.getByLabel(/준 양/).fill('1,5')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  const [rec] = await list(`dogs/${dog}/records`)
  expect(Number((rec.fields.amountG as { doubleValue?: number; integerValue?: string }).doubleValue ?? (rec.fields.amountG as { integerValue: string }).integerValue)).toBe(1.5)
})

test('B3-3 예방접종 — 규칙이 받지 않는 1999년은 화면이 이유를 보이고 단추를 끈다', async ({ page }) => {
  await login(page, 'b33@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  await page.goto(`/dogs/${dog}/vaccines`)
  await page.getByLabel('맞은 날').first().fill('1999-01-01')
  await expect(page.locator('main')).toContainText('2000년 1월 1일부터')
  await expect(page.getByRole('button', { name: '접종 남기기' })).toBeDisabled()
})

test('B3-2 카카오톡 안 브라우저 — 랜딩 · 증상 정보 · 건강 정보는 그대로, 로그인 화면에서만 안내', async ({ browser, baseURL }) => {
  const kakao = await browser.newContext({ baseURL, userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/122.0 Mobile Safari/537.36 KAKAOTALK 10.8.0' })
  const page = await kakao.newPage()
  for (const path of ['/', '/symptoms', '/health']) {
    await page.goto(path)
    await expect(page.locator('h1').first()).toBeVisible()
    await expect(page.getByText('카카오톡 안에서는 로그인이 안 돼요')).toHaveCount(0)
  }
  await page.goto('/login')
  await expect(page.getByText('카카오톡 안에서는 로그인이 안 돼요')).toBeVisible()
  await kakao.close()
})

test('B7 가족이 빠지면 강아지 「가족」 화면의 목록이 새로고침 없이 바뀐다', async ({ page }) => {
  await login(page, 'b7@example.com', '주인')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  const uid = await uidOf(page)
  await patch('users/uid-family', { displayName: { stringValue: '동생' }, dogs: strings([dog]) })
  await patch(`dogs/${dog}`, { members: strings([uid, 'uid-family']) }, ['members'])
  await page.goto(`/dogs/${dog}/family`)
  const family = page.getByRole('list', { name: '보리 가족 목록' })
  await expect(family).toContainText('동생')
  await patch(`dogs/${dog}`, { members: strings([uid]) }, ['members']) // 동생이 다른 기기에서 빠짐
  await expect(family).toHaveCount(0)
})

test('회원 탈퇴 — 가족 있는 관리자는 먼저 넘기라고 막고, 아니면 이메일을 똑같이 적어야 눌리고 탈퇴 뒤 소개 화면', async ({ page }) => {
  await login(page, 'bye@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  const uid = await uidOf(page)
  await patch(`dogs/${dog}`, { members: strings([uid, 'uid-family']) }, ['members'])
  await page.goto('/me/delete')
  const box = page.getByRole('group', { name: '계정 삭제' })
  await box.getByRole('button', { name: '계정 삭제(탈퇴)' }).click()
  await expect(box).toContainText('먼저 다른 가족에게 관리자를 넘겨야')
  await expect(box.getByRole('button', { name: '탈퇴하기' })).toHaveCount(0)
  await box.getByRole('button', { name: '닫기' }).click()
  await patch(`dogs/${dog}`, { members: strings([uid]) }, ['members'])
  let body: unknown = null
  let fail = true
  await page.route('**/deleteAccount', route => {
    body = route.request().postDataJSON()
    if (fail) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { status: 'UNAVAILABLE', message: '지금은 탈퇴를 처리할 수 없어요. 잠시 뒤 다시 해 주세요.' } }) })
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: { ok: true } }) })
  })
  await box.getByRole('button', { name: '계정 삭제(탈퇴)' }).click()
  await box.getByLabel('이메일 또는 이름 확인').fill('bye@example')
  await expect(box.getByRole('button', { name: '탈퇴하기' })).toBeDisabled()
  await box.getByLabel('이메일 또는 이름 확인').fill('BYE@example.com')
  // 병원 서류 — 기본은 「지우기」, 취소하고 다시 열면 기본으로 돌아온다
  await expect(box.getByRole('radio', { name: /지우기/ })).toBeChecked()
  // 기본값 그대로 보내면 delete 가 간다. 서버가 실패하면 화면에 남아 다시 할 수 있다
  await box.getByRole('button', { name: '탈퇴하기' }).click()
  await expect(box.getByRole('button', { name: '탈퇴하기' })).toBeEnabled()
  expect(body).toEqual({ data: { confirm: 'BYE@example.com', vetDocs: 'delete' } })
  // 「남기기」로 실패한 뒤 「지우기」로 바꿀 때만 알려 준다
  await expect(box).not.toContainText('「남기기」로 하다가 멈췄어요')
  await box.getByRole('radio', { name: /남기기/ }).check()
  await box.getByRole('button', { name: '탈퇴하기' }).click()
  await expect(box.getByRole('button', { name: '탈퇴하기' })).toBeEnabled()
  expect(body).toEqual({ data: { confirm: 'BYE@example.com', vetDocs: 'keep' } })
  await expect(box).not.toContainText('「남기기」로 하다가 멈췄어요')
  await box.getByRole('radio', { name: /지우기/ }).check()
  await expect(box).toContainText('「남기기」로 하다가 멈췄어요')
  fail = false
  await box.getByRole('radio', { name: /남기기/ }).check()
  await box.getByRole('button', { name: '취소' }).click()
  await box.getByRole('button', { name: '계정 삭제(탈퇴)' }).click()
  await expect(box.getByRole('radio', { name: /지우기/ })).toBeChecked()
  await box.getByRole('radio', { name: /남기기/ }).check()
  await box.getByLabel('이메일 또는 이름 확인').fill('BYE@example.com')
  await box.getByRole('button', { name: '탈퇴하기' }).click()
  await page.waitForURL(url => new URL(url).pathname === '/')
  expect(body).toEqual({ data: { confirm: 'BYE@example.com', vetDocs: 'keep' } })
})

test('로그인 — 만 14세 이상을 체크해야 Google 단추가 눌리고, 체크는 새로고침하면 남지 않는다', async ({ page }) => {
  await page.goto('/login')
  const google = page.getByRole('button', { name: 'Google 계정으로 계속하기' })
  const age = page.getByRole('checkbox', { name: '만 14세 이상이에요' })
  await expect(age).not.toBeChecked()
  await expect(google).toBeDisabled()
  await age.check()
  await expect(google).toBeEnabled()
  await age.uncheck()
  await expect(google).toBeDisabled()
  await age.check()
  await page.reload()
  await expect(age).not.toBeChecked()
  await expect(google).toBeDisabled()
})

test('로그인 — 구글에 「계정 고르기」를 꼭 요청한다 (로그인된 계정으로 바로 들어가지 않게)', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('checkbox', { name: '만 14세 이상이에요' }).check()
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Google 계정으로 계속하기' }).click()])
  await popup.waitForURL(/providerId=google\.com/)
  const params = new URL(popup.url()).searchParams.get('customParameters')
  expect(JSON.parse(params ?? '{}')).toEqual({ prompt: 'select_account' })
  await popup.close()
})

test('B3-3 규칙이 거절한 저장의 오류가 화면에 남는다 (되돌린 스냅샷이 지우지 않는다)', async ({ page }) => {
  await login(page, 'b33r@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  await page.goto(`/dogs/${dog}/weight`)
  await expect(page.getByLabel('체중 (kg)', { exact: true })).toBeVisible()
  // 화면 검사는 통과하지만 규칙(validSex)이 개 문서 고치기를 거절하게 만든다 → 체중 기록까지 같은 batch 로 되돌려진다
  await patch(`dogs/${dog}`, { sex: { stringValue: 'bad' } }, ['sex'])
  await page.getByLabel('체중 (kg)', { exact: true }).fill('9')
  await page.getByRole('button', { name: '체중 남기기' }).click()
  await expect(page.getByRole('alert').filter({ hasText: '저장할 수 없어요' })).toBeVisible()
  await page.waitForTimeout(2000)
  await expect(page.getByRole('alert').filter({ hasText: '저장할 수 없어요' })).toBeVisible()
  expect(await list(`dogs/${dog}/weights`)).toHaveLength(0)
})

test('B12 정보 고치기에서 체중을 바꾸면 체중 기록도 한 줄 남는다', async ({ page }) => {
  await login(page, 'b12@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  const before = (await list(`dogs/${dog}/weights`)).length
  await page.goto(`/dogs/${dog}/edit`)
  await page.locator('input[name=weightKg]').fill('9.5')
  await page.locator('form.dog-form button[type=submit]').click()
  await page.waitForURL(/\/dogs\?dog=/)
  const rows = await list(`dogs/${dog}/weights`)
  expect(rows).toHaveLength(before + 1)
  expect(rows.some(r => (r.fields.kg as { doubleValue?: number }).doubleValue === 9.5)).toBe(true)
})

test('B14 병원 서류 원본 받기에 실패해도 다시 열면 다시 받는다', async ({ page }) => {
  await login(page, 'b14@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  const uid = await uidOf(page)
  await patch(`dogs/${dog}/vetDocs/d1`, {
    kind: { stringValue: '처방전' }, date: { stringValue: '2026-11-20' }, by: { stringValue: uid },
    storagePath: { stringValue: `vetDocs/${dog}/d1/file.pdf` }, createdAt: { timestampValue: new Date().toISOString() },
  })
  let fetches = 0
  await page.route(/127\.0\.0\.1:9199/, route => { fetches++; return route.fulfill({ status: 403, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"error":{"code":403,"message":"x"}}' }) })
  await page.goto(`/dogs/${dog}/vet-docs`)
  await page.getByRole('button', { name: /원본 보기/ }).click()
  await expect(page.getByText('원본을 불러오지 못했어요')).toBeVisible({ timeout: 20_000 })
  const first = fetches
  await page.getByRole('button', { name: /원본 닫기/ }).click()
  await page.getByRole('button', { name: /원본 보기/ }).click()
  await expect.poll(() => fetches, { timeout: 20_000 }).toBeGreaterThan(first) // 예전엔 다시 받지 않았다
})

const firestoreDbs = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map(d => d.name ?? '').filter(n => n.startsWith('firestore/')))
test('로그아웃하면 이 기기의 화면 사본(IndexedDB)이 지워진다 — 다른 탭이 열려 있어도', async ({ page, context }) => {
  await login(page, 'cache@example.com', '보호자')
  await registerDog(page, '보리')
  expect((await firestoreDbs(page)).length).toBeGreaterThan(0)
  const other = await context.newPage()
  await other.goto('/today')
  await expect(other.locator('.dog-card')).toContainText('보리')
  await page.goto('/me')
  await page.getByRole('button', { name: '로그아웃' }).click()
  await page.waitForURL(/\/login/)
  await other.waitForURL(/\/login/)
  // 다른 탭이 늦게 놓으면 다음에 열 때 지운다. 로그인 화면이 다시 만드는 빈 DB 가 있을 수 있어 내용(강아지 문서)이 없는지 본다
  await page.reload()
  await expect.poll(() => page.evaluate(async () => {
    const names = (await indexedDB.databases()).map(d => d.name ?? '').filter(n => n.startsWith('firestore/'))
    let rows = 0
    for (const name of names) rows += await new Promise<number>((resolve, reject) => {
      const open = indexedDB.open(name)
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const store = [...db.objectStoreNames].find(n => n.startsWith('remoteDocuments'))
        if (!store) { db.close(); resolve(0); return }
        const get = db.transaction(store).objectStore(store).count()
        get.onsuccess = () => { db.close(); resolve(get.result) }
      }
    })
    return rows
  }), { timeout: 15_000 }).toBe(0)
})
