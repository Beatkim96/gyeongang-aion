// 2026-11-29 합친 결과 검토(#4 · #5 · #6) — 끊긴 채 저장할 때 반쪽만 남거나 말없이 사라지지 않는다
import { expect, request, test } from '@playwright/test'
import { login, registerDog, reset } from './helpers'

const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n')

test.beforeEach(async () => { await reset() })

async function count(path: string): Promise<number> {
  const api = await request.newContext()
  const json = await (await api.get(`${FS}/${path}`, { headers: { Authorization: 'Bearer owner' } })).json()
  await api.dispose()
  return (json.documents ?? []).length
}

test('끊긴 채 강아지 등록 → 오류 안내 · 연결 뒤 새로고침해도 유령 강아지 0 · 다시 등록하면 딱 1마리', async ({ page, context }) => {
  test.setTimeout(150_000)
  await login(page, 'reg-off@example.com', '보호자')
  await page.waitForURL(/\/dogs\/new/)
  await page.locator('input[name=name]').fill('보리')
  await page.locator('input[name=weightKg]').fill('8')
  await page.locator('input[name=birthYm]').fill('2021-03')
  await page.locator('input[name=walkMinPerDay]').fill('60')
  await context.setOffline(true)
  await page.locator('button[type=submit]').click()
  await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 90_000 })
  await context.setOffline(false)
  await page.reload()
  await page.waitForTimeout(5000) // 대기열에 남았다면 이 사이에 올라간다
  expect(await count('dogs')).toBe(0)
  await page.goto('/dogs/new')
  await registerDog(page, '보리')
  await expect(page.locator('.dog-card')).toContainText('보리')
  expect(await count('dogs')).toBe(1)
})

test('끊긴 채 병원 서류 저장 → 오류 안내 · 연결 뒤 새로고침해도 파일 없는 기록이 안 남는다', async ({ page, context }) => {
  test.setTimeout(150_000)
  await login(page, 'vet-off@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  await page.goto(`/dogs/${dog}/vet-docs`)
  await page.locator('input[type=file]').setInputFiles({ name: 'doc.pdf', mimeType: 'application/pdf', buffer: PDF })
  const form = page.getByRole('form', { name: '병원 기록 저장' })
  await expect(form).toBeVisible()
  await context.setOffline(true)
  await form.getByRole('button', { name: '병원 기록 저장' }).click()
  await expect(page.getByRole('alert').first()).toBeVisible({ timeout: 90_000 })
  await context.setOffline(false)
  await page.reload()
  await page.waitForTimeout(5000)
  expect(await count(`dogs/${dog}/vetDocs`)).toBe(0)
})

test('끊긴 동안 남긴 기록이 거절되면(기기 시계 1시간 빠름) 화면에 알린다', async ({ page, context }) => {
  test.setTimeout(120_000)
  await login(page, 'rec-off@example.com', '보호자')
  await registerDog(page, '보리')
  const dog = new URL(page.url()).searchParams.get('dog')!
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.waitForURL(/records\/new/)
  await expect(page.getByRole('button', { name: '사람 음식' })).toBeVisible() // 화면 조각을 다 받은 뒤에 끊는다
  await context.setOffline(true)
  await page.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 60 * 60_000 })
  await page.getByRole('button', { name: '사람 음식' }).click()
  await page.getByLabel('음식 이름').fill('삶은 고구마')
  await page.getByLabel(/준 양/).fill('25')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  const notice = page.getByText('인터넷이 끊긴 동안 남긴 기록이 저장되지 않았어요')
  await expect(notice).toBeVisible({ timeout: 60_000 })
  expect(await count(`dogs/${dog}/records`)).toBe(0)
  await page.getByRole('button', { name: '확인했어요' }).click()
  await expect(notice).toHaveCount(0)
})

test('둘째를 등록하거나 초대 코드로 합류하면 — 첫째가 아니라 그 강아지 화면이 뜨고 주소도 안 바뀐다', async ({ page }) => {
  await login(page, 'newdog@example.com', '보호자')
  await registerDog(page, '첫째')
  const first = new URL(page.url()).searchParams.get('dog')!
  await page.goto('/dogs/new')
  await registerDog(page, '둘째')
  await expect(page.locator('main')).toContainText('둘째의 오늘')
  const second = new URL(page.url()).searchParams.get('dog')!
  expect(second).not.toBe(first)
  await page.waitForTimeout(1500) // 주소 바로잡기(B19)가 뒤늦게 첫째로 바꾸지 않는지
  expect(new URL(page.url()).searchParams.get('dog')).toBe(second)

  // 합류 — 서버 joinDog 은 e2e 에 없어서, 서버가 하는 일(members · users.dogs)을 관리자 표시로 하고 답을 돌려준다
  const api = await request.newContext()
  const owner = { Authorization: 'Bearer owner' }
  const raw = await (await api.get(`${FS}/dogs/${first}`, { headers: owner })).json()
  const uid: string = raw.fields.members.arrayValue.values[0].stringValue
  await page.route('**/joinDog', async route => {
    const ids = (xs: string[]) => ({ arrayValue: { values: xs.map(stringValue => ({ stringValue })) } })
    await api.patch(`${FS}/dogs/joined-dog`, { headers: owner, data: { fields: { ...raw.fields, name: { stringValue: '셋째' }, members: ids(['uid-manager', uid]) } } })
    await api.patch(`${FS}/users/${uid}?updateMask.fieldPaths=dogs`, { headers: owner, data: { fields: { dogs: ids([first, second, 'joined-dog']) } } })
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: { dogId: 'joined-dog', name: '셋째' } }) })
  })
  await page.goto('/dogs/new') // 받은 코드로 합류하는 칸은 「강아지 등록」 화면에 있다 (2026-12-08)
  await page.getByRole('button', { name: '초대 코드 넣기' }).click()
  await page.getByLabel('초대 코드', { exact: true }).fill('ABC234')
  await page.getByRole('button', { name: '가족으로 합류' }).click()
  await page.waitForURL(/\/today/)
  await expect(page.locator('main')).toContainText('셋째의 오늘')
  await page.waitForTimeout(1500)
  expect(new URL(page.url()).searchParams.get('dog')).toBe('joined-dog')
  await api.dispose()
})
