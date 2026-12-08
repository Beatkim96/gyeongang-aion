// 교내 캡스톤경진대회 판넬 사진용 캡처 (2026-11-06, 진기 「최종본으로 판넬에 들어갈 사진 3장」) — 자동 시험이 아니다. SHOTS=1 · phone 프로젝트에서만.
//   cd .. && SHOTS=1 npx firebase emulators:exec --only auth,firestore --project gyeongang-164e8 "npm --prefix web run e2e:run -- panel-shots --project=phone --trace off"
//   결과: docs/design/2026-11-06/panel/raw/*.png  → make_panel_photos.py 가 설명을 얹어 3장으로 합친다
// 데이터·성분표 흉내는 video.spec.ts 와 같다 (몽이 · 진기 · 엄마 · 지난 6일 기록). 🔴 판정·권유 문장 없음.
import { test, type Browser, type Page } from '@playwright/test'
import { login, reset, seedFood } from './helpers'
import path from 'node:path'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/design/2026-11-06/panel/raw')
const LABEL_PHOTO = 'C:/MJC/실습/AI융합/sample_photos/web_t10.png'
test.skip(process.env.SHOTS !== '1', 'SHOTS=1 일 때만')
const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
const PC = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

async function mockRead(page: Page) {
  await page.route('**/readLabel', async route => {
    await sleep(300)
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: {
      productName: '네츄럴 발란스 오리지널 울트라', brand: null, target: '전연령', kind: 'feed',
      crudeProtein: 25, crudeFat: 10, crudeFiber: 2, crudeAsh: 6, moisture: 20, calcium: 0.7, phosphorus: 0.6,
      kcalPerKg: null, kcalUnitNote: null, readable: true, kcalEstimated: null, carbEstimated: null, existing: [],
      meta: { model: 'mock', fallback: false, inputTokens: 0, outputTokens: 0, ms: 300, costKrw: 0 } } }) })
  })
}

test('판넬 캡처', async ({ browser }, info) => {
  test.skip(info.project.name !== 'phone', '한 번만')
  test.setTimeout(600_000)
  mkdirSync(DIR, { recursive: true })
  const baseURL = info.project.use.baseURL!
  await reset()
  // ── 준비 (video.spec 과 같음) ──
  const setup = await browser.newContext({ baseURL, viewport: PC })
  const sp = await setup.newPage()
  await login(sp, 'demo@example.com', '진기'); await sp.waitForURL(/\/dogs\/new/)
  await sp.locator('input[name=name]').fill('몽이'); await sp.locator('input[name=weightKg]').fill('8'); await sp.locator('input[name=birthYm]').fill('2021-03')
  await sp.locator('input[name=neutered]').check(); await sp.locator('input[name=walkMinPerDay]').fill('60'); await sp.locator('input[name=breed]').fill('비숑 프리제')
  await sp.getByRole('button', { name: /등록/ }).click(); await sp.waitForURL(/\/today/)
  const dogId = new URL(sp.url()).searchParams.get('dog')!
  const docs = (await (await fetch(`${FS}/dogs`, { headers: OWNER })).json()).documents as { fields: { members: { arrayValue: { values: { stringValue: string }[] } } } }[]
  const uid = docs[0].fields.members.arrayValue.values[0].stringValue
  await seedFood('f1', { kind: 'feed', productName: '로얄캐닌 미니 인도어 어덜트', nameKey: '로얄캐닌미니인도어어덜트', kcalPerKg: 3737, toxic: false, createdBy: uid })
  await seedFood('t1', { kind: 'treat', productName: '포켄스 덴티페어리', nameKey: '포켄스덴티페어리', kcalPerKg: 3100, gramsPerPiece: 12, toxic: false, createdBy: uid })
  await fetch(`${FS}/users/fam1`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: { displayName: { stringValue: '엄마' } } }) })
  const rec = async (foodId: string, amountG: number, daysAgo: number, hour: number, by: string, pieces?: number) => {
    const at = new Date(); at.setDate(at.getDate() - daysAgo); at.setHours(hour, 10, 0, 0)
    const fields: Record<string, unknown> = { by: { stringValue: by }, foodId: { stringValue: foodId }, amountG: { integerValue: String(amountG) }, at: { timestampValue: at.toISOString() } }
    if (pieces) fields.pieces = { integerValue: String(pieces) }
    const r = await fetch(`${FS}/dogs/${dogId}/records`, { method: 'POST', headers: OWNER, body: JSON.stringify({ fields }) })
    if (!r.ok) throw new Error(`record seed ${r.status}`)
  }
  for (let d = 6; d >= 1; d--) { await rec('f1', 70, d, 8, uid); await rec('f1', 70, d, 19, d % 2 ? 'fam1' : uid); if (d % 3 === 0) await rec('t1', 24, d, 15, 'fam1', 2) }
  // 오늘 아침 기록 — 사료통 56%
  await rec('f1', 80, 0, 8, uid)
  await setup.close()

  const ctx = async (viewport: { width: number; height: number }, dpr: number) => {
    const c = await browser.newContext({ baseURL, viewport, deviceScaleFactor: dpr }); const p = await c.newPage(); await login(p, 'demo@example.com', '진기'); return { c, p }
  }
  // ── PC 홈 ──
  { const { c, p } = await ctx(PC, 2)
    await p.goto(`/today?dog=${dogId}`); await p.locator('.jar').waitFor(); await sleep(2500)
    await p.screenshot({ path: path.join(DIR, 'pc_home.png') })
    await p.locator('.jar-card').screenshot({ path: path.join(DIR, 'pc_jar_card.png') })
    await c.close() }
  // ── 폰 ──
  { const { c, p } = await ctx(PHONE, 3)
    await mockRead(p)
    const shot = async (name: string, full = false) => { await sleep(700); await p.screenshot({ path: path.join(DIR, `ph_${name}.png`), fullPage: full }) }
    await p.goto(`/today?dog=${dogId}`); await p.locator('.jar').waitFor(); await sleep(2500); await shot('home')
    await p.goto(`/foods/scan?dog=${dogId}`); await p.locator('.drop').waitFor(); await shot('scan')
    await p.locator('input[type=file]').setInputFiles(LABEL_PHOTO); await p.getByLabel('제품 이름').waitFor({ timeout: 20_000 }); await sleep(800)
    await shot('confirm_top'); await shot('confirm_full', true)
    await p.getByRole('button', { name: '제품 저장' }).click(); await p.getByRole('heading', { name: '제품을 등록했어요' }).waitFor(); await shot('done')
    await p.goto(`/foods/compare?dog=${dogId}`); await p.locator('.compare-list li').first().waitFor(); await shot('compare')
    await p.goto(`/stats?dog=${dogId}`); await p.locator('main').waitFor(); await sleep(600); await shot('stats'); await shot('stats_full', true)
    await p.goto(`/foods/toxic?dog=${dogId}`); await p.locator('main').waitFor(); await shot('toxic'); await shot('toxic_full', true)
    await p.goto(`/records/new?dog=${dogId}`); await p.getByLabel(/제품 검색/).fill('로얄'); await p.getByRole('button', { name: '로얄캐닌 미니 인도어 어덜트', exact: true }).click(); await p.getByLabel(/준 양/).fill('80'); await shot('record')
    await p.goto(`/me?dog=${dogId}`); await p.locator('.code-box').waitFor(); await shot('me')
    await c.close() }
})
