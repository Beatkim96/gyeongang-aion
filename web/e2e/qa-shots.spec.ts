// 검수용 전체 캡처 — 자동 시험이 아니다. SHOTS=1 · phone 프로젝트에서만 돌고, 폭 390 · 1280 · 1920 × 밝게/어둡게로 주요 화면을 전부 찍는다.
//   cd .. && SHOTS=1 npx firebase emulators:exec --only auth,firestore --project gyeongang-164e8 "npm --prefix web run e2e:run -- qa-shots --project=phone"
//   결과: QA_SHOTS_DIR (기본 ../../docs/design/2026-11-05/qa) 에 {폭}-{화면}-{light|dark}.png (전체 페이지)
// 2026-11-05 진기 「싹 다 점검」: 작은 모음 사진으로 넘기다 행 겹침을 놓쳤다 → 이 캡처는 **한 장씩 원래 크기로** 본다.
// 데이터는 일부러 험하게: 긴 제품명 · 음식 8개(스크롤) · 기록 4건(열량 모름 포함) · 간식 「개」 단위 · 사람 음식.
import { test, type Page } from '@playwright/test'
import { login, registerDog, reset, seedFood } from './helpers'
import path from 'node:path'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const DIR = process.env.QA_SHOTS_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/design/2026-11-05/qa')
test.skip(process.env.SHOTS !== '1', 'SHOTS=1 일 때만')
const WIDTHS = [390, 1280, 1920] as const

async function shotAll(page: Page, name: string) {
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: w < 600 ? 844 : 960 })
    await page.waitForTimeout(500)
    await page.screenshot({ path: path.join(DIR, `${w}-${name}-light.png`), fullPage: true })
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
    await page.waitForTimeout(150)
    await page.screenshot({ path: path.join(DIR, `${w}-${name}-dark.png`), fullPage: true })
    await page.evaluate(() => { delete document.documentElement.dataset.theme })
  }
}

test('검수 캡처', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', '폰 프로젝트에서 한 번만')
  test.setTimeout(600_000)
  mkdirSync(DIR, { recursive: true })
  await reset()
  await seedFood('seed-a', { kind: 'feed', productName: '샘플 사료 어덜트', nameKey: '샘플사료어덜트', kcalPerKg: 3600, toxic: false, createdBy: 'seed' })
  await seedFood('seed-b', { kind: 'treat', productName: '치킨 고구마말이', nameKey: '치킨고구마말이', kcalPerKg: 2700, gramsPerPiece: 5, toxic: false, createdBy: 'seed' })
  await seedFood('seed-c', { kind: 'treat', productName: '수제 오리 육포', nameKey: '수제오리육포', kcalPerKg: null, toxic: false, createdBy: 'seed' })
  await login(page, 'qa@example.com', '보호자')
  await registerDog(page, '막시무스')
  const dogId = new URL(page.url()).searchParams.get('dog')!
  const docs = (await (await fetch('http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents/dogs', { headers: { Authorization: 'Bearer owner' } })).json()).documents as { fields: { members: { arrayValue: { values: { stringValue: string }[] } } } }[]
  const uid = docs[0].fields.members.arrayValue.values[0].stringValue
  const mine: [string, Record<string, string | number | boolean | null>][] = [
    ['m1', { kind: 'feed', productName: '네츄럴코어 에코 유기농 95% 그레인프리 연어 어덜트 소형견', nameKey: '네츄럴코어에코', kcalPerKg: 3737, toxic: false }],
    ['m2', { kind: 'feed', productName: '어덜트', nameKey: '어덜트', kcalPerKg: null, kcalEstimated: 3020, toxic: false }],
    ['m3', { kind: 'feed', productName: '인섹트도그 미니 7.5kg', nameKey: '인섹트도그미니', kcalPerKg: 3765, toxic: false }],
    ['m4', { kind: 'feed', productName: '치와와 어덜트', nameKey: '치와와어덜트', kcalPerKg: 3528, toxic: false }],
    ['m5', { kind: 'treat', productName: '포켄스 덴티페어리 스몰', nameKey: '포켄스덴티페어리', kcalPerKg: 3100, gramsPerPiece: 12, toxic: false }],
    ['m6', { kind: 'treat', productName: '동결건조 북어 트릿', nameKey: '동결건조북어', kcalPerKg: 3300, toxic: false }],
    ['m7', { kind: 'human', productName: '고등어(구운 것)', nameKey: '고등어구운것', kcalPerKg: 2640, toxic: false }],
    ['m8', { kind: 'human', productName: '닭 간(삶은 것)', nameKey: '닭간삶은것', kcalPerKg: 1650, toxic: false }],
  ]
  for (const [id, f] of mine) await seedFood(id, { ...f, createdBy: uid })
  const record = async (q: string, name: string, amount: string) => {
    await page.goto(`/records/new?dog=${dogId}`)
    await page.getByLabel(/제품 검색/).fill(q)
    await page.getByRole('button', { name, exact: true }).click()
    await page.getByLabel(/준 양/).fill(amount)
    await page.locator('button[type=submit]').click()
    await page.waitForURL(/\/today/)
  }
  await page.setViewportSize({ width: 1280, height: 960 })
  await record('네츄', '네츄럴코어 에코 유기농 95% 그레인프리 연어 어덜트 소형견', '120')
  await record('치킨', '치킨 고구마말이', '3')
  await record('수제', '수제 오리 육포', '10')
  await record('어덜', '어덜트', '100')
  await page.waitForTimeout(1600)
  await shotAll(page, 'home')
  // 기록 — 제품 고른 상태
  await page.goto(`/records/new?dog=${dogId}`)
  await page.getByLabel(/제품 검색/).fill('네츄')
  await page.getByRole('button', { name: '네츄럴코어 에코 유기농 95% 그레인프리 연어 어덜트 소형견', exact: true }).click()
  await page.getByLabel(/준 양/).fill('80')
  await shotAll(page, 'record')
  // 기록 — 사람 음식 탭, 독성 품목
  await page.goto(`/records/new?dog=${dogId}`)
  await page.getByRole('button', { name: '사람 음식', exact: true }).click()
  await page.getByRole('button', { name: '과일', exact: true }).click()
  await page.getByRole('button', { name: '포도(캠벨얼리, 생것)', exact: true }).click()
  await page.getByLabel(/준 양/).fill('20')
  await shotAll(page, 'record-human')
  for (const [name, url] of [['foods', '/foods/manage'], ['compare', '/foods/compare'], ['find', '/foods/find'], ['scan', '/foods/scan'], ['stats', '/stats'], ['dogs', '/dogs'], ['me', '/me'], ['toxic', '/foods/toxic'], ['symptoms', '/symptoms'], ['help', '/help']] as const) {
    await page.goto(`${url}?dog=${dogId}`)
    await page.waitForTimeout(900)
    await shotAll(page, name)
  }
  await page.goto(`/dogs/${dogId}/weight?dog=${dogId}`)
  await page.waitForTimeout(600)
  await shotAll(page, 'weight')
  await page.goto(`/dogs/${dogId}/edit?dog=${dogId}`)
  await page.waitForTimeout(600)
  await shotAll(page, 'edit')
  await page.goto(`/foods/scan?edit=m1&dog=${dogId}`)
  await page.waitForTimeout(900)
  await shotAll(page, 'fix')
  // 로그인 화면 — 로그아웃 상태 컨텍스트
  const ctx = await page.context().browser()!.newContext({ baseURL: info.project.use.baseURL })
  const p2 = await ctx.newPage()
  await p2.goto('/login'); await p2.waitForTimeout(800)
  await shotAll(p2, 'login')
  await p2.goto('/'); await p2.waitForTimeout(800)
  await shotAll(p2, 'landing')
  await ctx.close()
})
