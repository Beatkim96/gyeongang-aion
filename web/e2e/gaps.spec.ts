// 2026-11-26 기능 빈틈 점검 — B1 가족 관리 · B2 가족이 등록한 음식 고정 · B3 kcal/g · B4 성분표 오류 문구
// 서버 함수(resetInviteCode · removeFamily · readLabel)는 e2e 에뮬레이터에 없어서 응답을 흉내 낸다 (다른 spec 의 readLabel 과 같은 방식)
import { expect, request, test, type Page } from '@playwright/test'
import { login, registerDog, reset, seedFood } from './helpers'

const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner' }
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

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
async function read(path: string) {
  const api = await request.newContext()
  const json = await (await api.get(`${FS}/${path}`, { headers: OWNER })).json()
  await api.dispose()
  return json
}

test('B2 가족이 등록한 사료도 음식 관리에서 자주 주는 것에 고정한다', async ({ page }) => {
  await login(page, 'b2@example.com', '보호자')
  await registerDog(page, '콩이')
  const dog = new URL(page.url()).searchParams.get('dog')!
  const uid = await uidOf(page)
  await seedFood('fam-feed', { kind: 'feed', productName: '가족 사료', nameKey: '가족사료', toxic: false, createdBy: 'uid-family', kcalPerKg: 3600 })
  await patch(`dogs/${dog}/records/r1`, { by: { stringValue: 'uid-family' }, foodId: { stringValue: 'fam-feed' }, amountG: { integerValue: '80' }, at: { timestampValue: new Date().toISOString() } })
  await page.goto(`/foods/manage?dog=${dog}`)
  await expect(page.locator('main')).toContainText('아직 등록한 음식이 없어요.') // 내가 등록한 건 여전히 없다
  const family = page.getByRole('list', { name: '가족이 등록한 음식 목록' })
  await expect(family.getByRole('listitem')).toHaveCount(1)
  await expect(family.getByRole('link', { name: /수치 고치기/ })).toHaveCount(0) // 남의 제품은 못 고친다 (규칙)
  await family.getByRole('button', { name: '가족 사료 자주 주는 것에 추가' }).click()
  await expect(family.getByRole('button', { name: '가족 사료 자주 주는 것에서 빼기' })).toHaveAttribute('aria-pressed', 'true')
  // 화면이 먼저 바뀌고 저장은 그 뒤에 간다 (오프라인 캐시). 2026-11-29 시험이 저장 요청보다 1ms 먼저 서버를 읽어 실패 → 저장될 때까지 기다린다
  await expect.poll(async () => ((await read(`users/${uid}`)).fields?.frequentFoodIds?.arrayValue?.values ?? []).map((v: { stringValue: string }) => v.stringValue)).toContain('fam-feed')
})

test('B1 처음 등록한 사람은 코드 바꾸기 · 가족 내보내기 · 가족은 안내만, 빠진 강아지가 있어도 목록이 깨지지 않는다', async ({ page }) => {
  await login(page, 'b1@example.com', '주인')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  const uid = await uidOf(page)
  await patch('users/uid-family', { displayName: { stringValue: '동생' }, dogs: strings([dog]) })
  // 코드가 아직 없으면 「바꾸기」는 안 보이고 「만들기」만 (2026-12-06). 가족 화면은 강아지 쪽으로 옮겼다 (2026-12-08)
  await page.goto(`/dogs/${dog}/family`)
  await expect(page.getByRole('button', { name: '보리 초대 코드 만들기' })).toBeVisible()
  await expect(page.getByRole('button', { name: '초대 코드 바꾸기' })).toHaveCount(0)
  await patch(`dogs/${dog}`, { members: strings([uid, 'uid-family']), inviteCode: { stringValue: 'OLD123' } }, ['members', 'inviteCode'])
  // 내가 빠진 강아지 id 가 users.dogs 에 남아 있어도(권한 없음) 나머지 강아지는 보여야 한다
  await patch('dogs/gone', { name: { stringValue: '남의 개' }, members: strings(['uid-x']), inviteCode: { stringValue: 'GONE99' }, weightKg: { integerValue: '5' } })
  await patch(`users/${uid}`, { dogs: strings([dog, 'gone']) }, ['dogs'])
  let removeBody: unknown = null
  await page.route('**/resetInviteCode', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: { inviteCode: 'NEW234' } }) }))
  await page.route('**/removeFamily', route => { removeBody = route.request().postDataJSON(); return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: { inviteCode: 'NEW567' } }) }) })
  await page.goto('/me')
  const manage = page.getByRole('group', { name: '보리 가족 관리' })
  await expect(page.locator('main')).not.toContainText('남의 개')
  await expect(page.locator('main')).not.toContainText('문제가 생겼어요')
  await expect(page.getByRole('link', { name: '보리 가족' })).toBeVisible() // 내 정보에는 그리로 가는 줄만 남는다
  await page.goto(`/dogs/${dog}/family`)
  await manage.getByRole('button', { name: '초대 코드 바꾸기' }).click()
  await manage.getByRole('button', { name: '새 코드로 바꾸기' }).click()
  await expect(page.locator('.code-box')).toContainText('NEW234')
  const list = manage.getByRole('list', { name: '보리 가족 목록' })
  await expect(list).toContainText('동생')
  await list.getByRole('button', { name: '동생 내보내기' }).click()
  await list.getByRole('button', { name: '내보내기 확인' }).click()
  await expect(page.locator('.code-box')).toContainText('NEW567')
  await expect(manage.getByRole('list', { name: '보리 가족 목록' })).toHaveCount(0)
  expect(removeBody).toEqual({ data: { dogId: dog, uid: 'uid-family' } })
})

test('B1 합류한 가족에게는 관리 버튼 대신 안내 · 가족은 자유롭게 빠진다', async ({ page }) => {
  await login(page, 'b1f@example.com', '동생')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  const uid = await uidOf(page)
  await patch(`dogs/${dog}`, { members: strings(['uid-first', uid]) }, ['members'])
  await page.goto(`/dogs/${dog}/family`)
  await expect(page.locator('main')).toContainText('관리자가 할 수 있어요')
  await expect(page.getByRole('button', { name: '초대 코드 바꾸기' })).toHaveCount(0)
  await page.goto(`/dogs/${dog}/edit`)
  const leave = page.getByRole('group', { name: '강아지 등록 제거' })
  await leave.getByRole('button', { name: '강아지 등록 제거' }).click()
  await expect(leave).toContainText('가족은 계속 쓸 수 있어요')
  // 11/29 점검 B4: 빠지기는 서버 leaveDog (e2e 에뮬레이터엔 함수가 없어 서버가 하는 일을 흉내 낸다)
  let leaveBody: unknown = null
  await page.route('**/leaveDog', async route => {
    leaveBody = route.request().postDataJSON()
    await patch(`dogs/${dog}`, { members: strings(['uid-first']) }, ['members'])
    await patch(`users/${uid}`, { dogs: strings([]) }, ['dogs'])
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: { ok: true } }) })
  })
  await leave.getByRole('button', { name: '내 목록에서 빼기' }).click()
  await page.waitForURL(/\/dogs$/)
  const raw = await read(`dogs/${dog}`)
  expect(raw.fields.members.arrayValue.values.map((v: { stringValue: string }) => v.stringValue)).toEqual(['uid-first'])
  expect(leaveBody).toEqual({ data: { dogId: dog } })
})

test('관리자는 가족이 있으면 먼저 관리자를 넘겨야 빠진다 · 넘기기는 서버 함수로', async ({ page }) => {
  await login(page, 'mgr@example.com', '주인')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  const uid = await uidOf(page)
  await patch('users/uid-family', { displayName: { stringValue: '동생' }, dogs: strings([dog]) })
  await patch(`dogs/${dog}`, { members: strings([uid, 'uid-family']) }, ['members'])
  await page.goto(`/dogs/${dog}/edit`)
  const leave = page.getByRole('group', { name: '강아지 등록 제거' })
  await leave.getByRole('button', { name: '강아지 등록 제거' }).click()
  await expect(leave).toContainText('먼저 관리자를 넘겨야')
  await expect(leave.getByRole('button', { name: '내 목록에서 빼기' })).toHaveCount(0)
  let body: unknown = null
  await page.route('**/transferManager', async route => {
    body = route.request().postDataJSON()
    await patch(`dogs/${dog}`, { members: strings(['uid-family', uid]) }, ['members']) // 서버가 하는 순서 바꾸기를 흉내
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: { ok: true } }) })
  })
  await leave.getByRole('link', { name: '「가족」에서 관리자 넘기기' }).click()
  await page.waitForURL(new RegExp(`/dogs/${dog}/family$`))
  const manage = page.getByRole('group', { name: '보리 가족 관리' })
  await manage.getByRole('button', { name: '동생에게 관리자 넘기기' }).click()
  await manage.getByRole('button', { name: '관리자 넘기기 확인' }).click()
  await expect(page.locator('main')).toContainText('동생님이 이제 관리자예요')
  expect(body).toEqual({ data: { dogId: dog, uid: 'uid-family' } })
  await expect(page.locator('main')).toContainText('관리자가 할 수 있어요')
  await page.goto(`/dogs/${dog}/edit`)
  await page.getByRole('button', { name: '강아지 등록 제거' }).click()
  await expect(page.getByRole('button', { name: '내 목록에서 빼기' })).toBeVisible()
})

test('B3·B4 성분표 — kcal/g 숫자는 바꾸기 안내, 서버가 바쁘면 다시 찍으라고 하지 않는다', async ({ page }) => {
  await login(page, 'b34@example.com', '보호자')
  await registerDog(page, '콩이')
  await page.route('**/readLabel', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { status: 'UNAVAILABLE', message: 'AI 서버가 잠시 바빠요. 잠시 뒤 같은 사진으로 다시 해 주세요.', details: { reason: 'busy' } } }) }))
  await page.goto('/foods/scan?source=upload')
  await page.locator('input[type=file]').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: PNG })
  await expect(page.locator('main')).toContainText('AI 서버가 잠시 바빠요')
  await expect(page.locator('main')).not.toContainText('반사광')
  await page.unroute('**/readLabel')
  await page.route('**/readLabel', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: {
    productName: '그램 사료', brand: null, target: null, kind: 'feed', readable: true, kcalPerKg: null, kcalUnitNote: '3.6kcal/g',
    crudeProtein: 26, crudeFat: 14, crudeFiber: 4, crudeAsh: 8, moisture: 10, calcium: null, phosphorus: null, existing: [],
  } }) }))
  await page.locator('input[type=file]').setInputFiles({ name: 'label.png', mimeType: 'image/png', buffer: PNG })
  const kcal = page.getByLabel('열량 (kcal/kg)')
  await kcal.fill('3.6')
  await page.getByRole('button', { name: '제품 저장' }).click()
  await expect(page.locator('main')).toContainText('열량은 1kg당 숫자로 적어 주세요')
  await page.getByRole('button', { name: '3600 kcal/kg 로 바꾸기' }).click()
  await expect(kcal).toHaveValue('3600')
})
