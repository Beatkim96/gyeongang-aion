// 11/11 멘토 피드백 전/후 비교 캡처 — SHOTS=1 · phone 프로젝트에서만. TAG=before|after → docs/design/2026-11-11/mentor/{TAG}_*.png
//   ① 표지 발자국 패턴 ② 견강하게 타이틀(로고) ③ 강조할 곳 강조
import { test } from '@playwright/test'
import { login, reset, seedFood } from './helpers'
import path from 'node:path'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/design/2026-11-11/mentor')
const TAG = process.env.TAG ?? 'before'
test.skip(process.env.SHOTS !== '1', 'SHOTS=1 일 때만')
const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
test('멘토 피드백 캡처', async ({ browser }, info) => {
  test.skip(info.project.name !== 'phone', '한 번만')
  test.setTimeout(300_000); mkdirSync(DIR, { recursive: true })
  const baseURL = info.project.use.baseURL!
  await reset()
  // 로그아웃 상태 — 표지(랜딩) · 로그인
  for (const [vw, w, h] of [['pc', 1440, 900], ['ph', 390, 844]] as const) {
    const c = await browser.newContext({ baseURL, viewport: { width: w, height: h }, deviceScaleFactor: 2 }); const p = await c.newPage()
    await p.goto('/'); await p.waitForTimeout(1200); await p.screenshot({ path: path.join(DIR, `${TAG}_${vw}_landing.png`) })
    await p.goto('/login'); await p.waitForTimeout(1000); await p.screenshot({ path: path.join(DIR, `${TAG}_${vw}_login.png`) })
    await c.close()
  }
  // 로그인 — 몽이 데이터
  const setup = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } }); const sp = await setup.newPage()
  await login(sp, 'demo@example.com', '진기'); await sp.waitForURL(/\/dogs\/new/)
  await sp.locator('input[name=name]').fill('몽이'); await sp.locator('input[name=weightKg]').fill('8'); await sp.locator('input[name=birthYm]').fill('2021-03')
  await sp.locator('input[name=neutered]').check(); await sp.locator('input[name=walkMinPerDay]').fill('60'); await sp.locator('input[name=breed]').fill('비숑 프리제')
  await sp.getByRole('button', { name: /등록/ }).click(); await sp.waitForURL(/\/today/)
  const dogId = new URL(sp.url()).searchParams.get('dog')!
  const docs = (await (await fetch(`${FS}/dogs`, { headers: OWNER })).json()).documents as { fields: { members: { arrayValue: { values: { stringValue: string }[] } } } }[]
  const uid = docs[0].fields.members.arrayValue.values[0].stringValue
  await seedFood('f1', { kind: 'feed', productName: '로얄캐닌 미니 인도어 어덜트', nameKey: '로얄캐닌미니인도어어덜트', kcalPerKg: 3737, toxic: false, createdBy: uid })
  const at = new Date(); at.setHours(8, 10, 0, 0)
  await fetch(`${FS}/dogs/${dogId}/records`, { method: 'POST', headers: OWNER, body: JSON.stringify({ fields: { by: { stringValue: uid }, foodId: { stringValue: 'f1' }, amountG: { integerValue: '80' }, at: { timestampValue: at.toISOString() } } }) })
  await setup.close()
  for (const [vw, w, h] of [['pc', 1440, 900], ['ph', 390, 844]] as const) {
    const c = await browser.newContext({ baseURL, viewport: { width: w, height: h }, deviceScaleFactor: 2 }); const p = await c.newPage()
    await login(p, 'demo@example.com', '진기'); await p.goto(`/today?dog=${dogId}`); await p.locator('.jar').waitFor(); await p.waitForTimeout(2500)
    await p.screenshot({ path: path.join(DIR, `${TAG}_${vw}_home.png`) })
    await c.close()
  }
})
