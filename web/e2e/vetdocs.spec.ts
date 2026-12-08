// 11/25 병원 기록 (검진 결과지·진단서 보관 — 경진대회 심사위원 제안)
// 🔴 Storage 에뮬레이터가 필요하다 — test:e2e 가 auth,firestore,storage 를 띄운다 (package.json). 옮겨 적기(readVetDoc)는 흉내만.
import { expect, request, test } from '@playwright/test'
import { login, noSideScroll, openHelp, registerDog, reset } from './helpers'

const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner' }
// 48×48 PNG — 화면이 JPEG 로 다시 만들어 올린다
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAAAAAByaaZbAAAAK0lEQVR42mOUYyANMDEMOg2Md4aBH0bjYTQeRuNhNB5G42E0HkbjYdD6AQD/4AYxMXFUZgAAAABJRU5ErkJggg==', 'base64')
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')

test.beforeEach(async () => { await reset() })

async function openVetDocs(page: import('@playwright/test').Page) {
  await page.goto('/dogs')
  await page.getByRole('link', { name: '병원 기록' }).first().click()
  await page.waitForURL(/\/dogs\/[^/]+\/vet-docs/)
}

test('병원 기록: 사진 → 옮겨 적기(확인·고치기) → 저장 → 원본 보기 → 체중 기록에도 남기기 → 지우기', async ({ page }) => {
  await login(page, 'vet@example.com', '진료'); await registerDog(page, '콩이')
  let calls = 0
  await page.route('**/readVetDoc', route => { calls++; return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: {
    date: '2026-11-20', clinic: '튼튼 동물병원', readable: true,
    extracted: { weightKg: 6.2, bodyCondition: '5/9', dailyAmountG: 80, nextVisit: '2026-12-10' },
    meta: { model: 'mock', inputTokens: 0, outputTokens: 0, ms: 0, costKrw: 0 },
  } }) }) })
  await openVetDocs(page)
  await expect(page.locator('main')).toContainText('아직 보관한 병원 기록이 없어요.')
  await page.locator('input[type=file]').setInputFiles({ name: 'result.png', mimeType: 'image/png', buffer: PNG })
  const form = page.getByRole('form', { name: '병원 기록 저장' })
  await expect(form).toContainText('적힌 내용을 그대로 옮겨요. 내용 해석이나 진단은 하지 않아요.')
  await noSideScroll(page)
  expect(calls).toBe(0) // 고르기만 해선 보내지 않는다
  await form.getByRole('button', { name: '사진에서 항목 옮겨 적기' }).click()
  await expect(page.locator('.vet-notice')).toContainText('옮겨 적었어요')
  expect(calls).toBe(1)
  await expect(form.getByLabel('서류 날짜')).toHaveValue('2026-11-20')
  await expect(form.getByLabel('병원 이름 (선택)')).toHaveValue('튼튼 동물병원')
  await expect(form.getByLabel('체중 (kg)')).toHaveValue('6.2')
  await expect(form.getByLabel('신체충실지수 (적힌 그대로)')).toHaveValue('5/9')
  // 사용자가 고친 값이 저장된다
  await form.getByLabel('하루 급여량 (g)').fill('85')
  await form.getByRole('button', { name: '병원 기록 저장' }).click()
  await expect(page.locator('.vet-notice')).toContainText('병원 기록을 저장했어요.')
  // 돌아가기는 보던 강아지의 건강 화면으로 (2026-12-06 — 예전엔 첫 강아지로 갔다)
  await expect(page.getByRole('link', { name: '건강으로', exact: true })).toHaveAttribute('href', /\/dogs\?dog=.+/)

  const list = page.getByRole('list', { name: '병원 기록 목록' })
  await expect(list).toContainText('2026-11-20 · 검진 결과지')
  await expect(list).toContainText('튼튼 동물병원')
  await expect(list).toContainText('하루 급여량 85 g')
  await expect(list).not.toContainText('비만')
  await list.getByRole('button', { name: /원본 보기/ }).click()
  await expect(list.getByRole('img', { name: '2026-11-20 검진 결과지 원본' })).toBeVisible()
  await noSideScroll(page)

  // 체중은 누를 때만 체중 기록이 된다
  const offer = page.locator('section').filter({ hasText: '체중 기록에도 남길까요?' })
  await expect(offer).toContainText('6.2 kg')
  await offer.getByRole('button', { name: '체중 기록에도 남기기' }).click()
  await expect(page.locator('.vet-notice')).toContainText('6.2 kg 을 체중 기록에 남겼어요')
  await page.goto('/dogs')
  await expect(page.locator('main')).toContainText('6.2 kg')
  await openVetDocs(page)

  page.once('dialog', d => d.accept())
  await list.getByRole('button', { name: '2026-11-20 검진 결과지 지우기' }).click()
  await expect(page.locator('main')).toContainText('아직 보관한 병원 기록이 없어요.')
})

test('병원 기록: 옮겨 적기 없이 PDF 직접 적어 저장 · 가족은 보지만 못 지운다 · 체중 없으면 체중 제안 없음', async ({ page, browser }) => {
  await login(page, 'vetpdf@example.com', '보호자'); await registerDog(page, '보리')
  let calls = 0
  await page.route('**/readVetDoc', route => { calls++; return route.abort() })
  await openVetDocs(page)
  await page.locator('input[type=file]').setInputFiles({ name: 'doc.pdf', mimeType: 'application/pdf', buffer: PDF })
  const form = page.getByRole('form', { name: '병원 기록 저장' })
  await form.getByLabel('종류').selectOption('진단서')
  await form.getByLabel('서류 날짜').fill('2026-11-01')
  await form.getByRole('button', { name: '병원 기록 저장' }).click()
  await expect(page.locator('.vet-notice')).toContainText('병원 기록을 저장했어요.')
  expect(calls).toBe(0) // 고르지 않으면 AI 로 안 간다
  await expect(page.getByText('체중 기록에도 남길까요?')).toHaveCount(0)
  const list = page.getByRole('list', { name: '병원 기록 목록' })
  await expect(list).toContainText('2026-11-01 · 진단서')
  await list.getByRole('button', { name: /원본 보기/ }).click()
  await expect(list.getByRole('link', { name: 'PDF 열기' })).toBeVisible()

  // 가족 — 초대 코드 합류(joinDog)는 함수 에뮬레이터가 없어서, 관리자 표시로 members · users.dogs 를 직접 넣는다
  const other = await browser.newContext()
  const fam = await other.newPage()
  await login(fam, 'vetfam@example.com', '가족'); await registerDog(fam, '두부')
  const api = await request.newContext()
  type DogDoc = { name: string; fields: { name: { stringValue: string }; members: { arrayValue: { values: { stringValue: string }[] } } } }
  const all = (await (await api.get(`${FS}/dogs`, { headers: OWNER })).json()).documents as DogDoc[]
  const bori = all.find(d => d.fields.name.stringValue === '보리')!
  const dubu = all.find(d => d.fields.name.stringValue === '두부')!
  const id = (d: DogDoc) => d.name.split('/').pop()!
  const ownerUid = bori.fields.members.arrayValue.values[0].stringValue
  const famUid = dubu.fields.members.arrayValue.values[0].stringValue
  const list2 = (xs: string[]) => ({ arrayValue: { values: xs.map(stringValue => ({ stringValue })) } })
  expect((await api.patch(`${FS}/dogs/${id(bori)}?updateMask.fieldPaths=members`, { headers: OWNER, data: { fields: { members: list2([ownerUid, famUid]) } } })).ok()).toBeTruthy()
  expect((await api.patch(`${FS}/users/${famUid}?updateMask.fieldPaths=dogs`, { headers: OWNER, data: { fields: { dogs: list2([id(dubu), id(bori)]) } } })).ok()).toBeTruthy()
  await api.dispose()
  await fam.goto(`/dogs/${id(bori)}/vet-docs`)
  const famList = fam.getByRole('list', { name: '병원 기록 목록' })
  await expect(famList).toContainText('2026-11-01 · 진단서')
  await expect(famList.getByRole('button', { name: /지우기/ })).toHaveCount(0)
  await other.close()
})

test('병원 기록: 도움말·개인정보처리방침에 적혀 있다', async ({ page }) => {
  await openHelp(page)
  await expect(page.locator('main')).toContainText('병원 기록은?')
  await page.goto('/privacy')
  const main = page.locator('main')
  await expect(main).toContainText('병원 기록 파일은 성분표 사진과 달리 저장합니다.')
  await expect(main).toContainText('Google Cloud Storage')
})
