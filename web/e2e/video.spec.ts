// 시연 영상 장면 녹화 — 자동 시험이 아니다. SHOTS=1 · phone 프로젝트에서만 돈다. (2026-11-06, AI:ON 중간 제출용 시연 영상)
//   cd .. && SHOTS=1 npx firebase emulators:exec --only auth,firestore --project gyeongang-164e8 "npm --prefix web run e2e:run -- video --project=phone"
//   결과: VIDEO_DIR (기본 ../../docs/design/2026-11-05/video/raw) 에 s1.webm … s7.webm (장면 0·8 로고 카드는 ffmpeg 가 만든다)
// 장면·초는 바탕화면 「시연영상_대본_v1.md」 2절 장면표 그대로. 헤드리스라 주소창이 없어 에뮬레이터로 찍어도 localhost 가 안 보인다.
// 성분표 읽기는 서버 함수를 흉내 낸다 — 응답값은 그 사진(c:\MJC\실습\AI융합\sample_photos\web_t10.png)의 정답표 값 그대로 (열량 표기 없는 봉투 → 「추정」 흐름).
// 🔴 판정·권유 문장은 화면에도 없다. 데모 계정 이름 「진기」, 강아지 「몽이」(비숑 프리제 8kg).
import { test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { login, reset, seedFood } from './helpers'
import path from 'node:path'
import { mkdirSync, renameSync, existsSync, writeFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const DIR = process.env.VIDEO_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/design/2026-11-05/video/raw')
const LABEL_PHOTO = 'C:/MJC/실습/AI융합/sample_photos/web_t10.png'
test.skip(process.env.SHOTS !== '1', 'SHOTS=1 일 때만')

const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
// PC 는 1536×864(16:9)로 찍고 ffmpeg 가 1920×1080 으로 키운다 — 1920 그대로면 본문(최대 1120px)이 작게 보인다
const PC = { width: 1536, height: 864 }
const PHONE = { width: 390, height: 844 }

/** 장면 하나 = 컨텍스트 하나(영상 파일 하나). 끝나면 파일 이름을 장면 이름으로 바꾼다 */
// timing.json: 장면 이름 → 영상 안에서 「장면이 준비된 시각」(초). 앞의 로그인 화면은 ffmpeg 가 이 값으로 잘라 낸다
function markTiming(name: string, sec: number) {
  const f = path.join(DIR, 'timing.json')
  const cur = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as Record<string, number> : {}
  cur[name] = Math.round(sec * 100) / 100
  writeFileSync(f, JSON.stringify(cur, null, 2))
}
// SCENES=s5,s6 처럼 주면 그 장면만 다시 찍는다 (준비 단계는 늘 돈다)
const ONLY = process.env.SCENES ? new Set(process.env.SCENES.split(',')) : null
async function scene(browser: Browser, baseURL: string, name: string, size: { width: number; height: number }, run: (page: Page, mark: () => void, ctx: BrowserContext) => Promise<void>) {
  if (ONLY && !ONLY.has(name)) return
  const t0 = Date.now()
  const ctx = await browser.newContext({ baseURL, viewport: size, deviceScaleFactor: 1, recordVideo: { dir: DIR, size } })
  const page = await ctx.newPage()
  await login(page, 'demo@example.com', '진기')
  await run(page, () => markTiming(name, (Date.now() - t0) / 1000), ctx)
  const video = page.video()
  await ctx.close()
  const p = await video!.path()
  const dest = path.join(DIR, `${name}.webm`)
  if (existsSync(dest)) renameSync(dest, dest.replace('.webm', `.${Date.now()}.old.webm`))
  renameSync(p, dest)
}
/** 천천히 스크롤 — 한 번에 뛰지 않고 여러 번 조금씩 */
async function scrollSlow(page: Page, total: number, steps = 24, gap = 60) {
  for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, total / steps); await sleep(gap) }
}
async function moveTo(page: Page, sel: string, dx = 0, dy = 0) {
  const b = await page.locator(sel).first().boundingBox(); if (!b) return
  await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 25 })
}

test('시연 영상 장면 녹화', async ({ browser }, info) => {
  test.skip(info.project.name !== 'phone', '한 번만')
  test.setTimeout(900_000)
  mkdirSync(DIR, { recursive: true })
  const baseURL = info.project.use.baseURL!
  await reset()

  // ── 준비: 로그인 · 강아지 등록 · 제품 2개(내 이름으로) · 지난 6일 기록(통계·자주 주는 것용) ──
  const setup = await browser.newContext({ baseURL, viewport: PC })
  const sp = await setup.newPage()
  await login(sp, 'demo@example.com', '진기')
  await sp.waitForURL(/\/dogs\/new/)
  await sp.locator('input[name=name]').fill('몽이')
  await sp.locator('input[name=weightKg]').fill('8')
  await sp.locator('input[name=birthYm]').fill('2021-03')
  await sp.locator('input[name=neutered]').check()
  await sp.locator('input[name=walkMinPerDay]').fill('60')
  await sp.locator('input[name=breed]').fill('비숑 프리제')
  await sp.getByRole('button', { name: /등록/ }).click()
  await sp.waitForURL(/\/today/)
  const dogId = new URL(sp.url()).searchParams.get('dog')!
  const docs = (await (await fetch(`${FS}/dogs`, { headers: OWNER })).json()).documents as { fields: { members: { arrayValue: { values: { stringValue: string }[] } } } }[]
  const uid = docs[0].fields.members.arrayValue.values[0].stringValue
  await seedFood('f1', { kind: 'feed', productName: '로얄캐닌 미니 인도어 어덜트', nameKey: '로얄캐닌미니인도어어덜트', kcalPerKg: 3737, toxic: false, createdBy: uid })
  await seedFood('t1', { kind: 'treat', productName: '포켄스 덴티페어리', nameKey: '포켄스덴티페어리', kcalPerKg: 3100, gramsPerPiece: 12, toxic: false, createdBy: uid })
  // 가족 한 명(엄마) — 이름만 users 에 심는다. 통계 「가족별」과 기록 줄의 이름에 쓰인다
  await fetch(`${FS}/users/fam1`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: { displayName: { stringValue: '엄마' } } }) })
  const rec = async (foodId: string, amountG: number, daysAgo: number, hour: number, by: string, pieces?: number) => {
    const at = new Date(); at.setDate(at.getDate() - daysAgo); at.setHours(hour, 10, 0, 0)
    const fields: Record<string, unknown> = { by: { stringValue: by }, foodId: { stringValue: foodId }, amountG: { integerValue: String(amountG) }, at: { timestampValue: at.toISOString() } }
    if (pieces) fields.pieces = { integerValue: String(pieces) }
    const r = await fetch(`${FS}/dogs/${dogId}/records`, { method: 'POST', headers: OWNER, body: JSON.stringify({ fields }) })
    if (!r.ok) throw new Error(`record seed ${r.status}`)
  }
  for (let d = 6; d >= 1; d--) {
    await rec('f1', 70, d, 8, uid)
    await rec('f1', 70, d, 19, d % 2 ? 'fam1' : uid)
    if (d % 3 === 0) await rec('t1', 24, d, 15, 'fam1', 2)
  }
  await setup.close()

  // ── 1. PC 홈 — 오늘 기록 0, 사료통 빈 상태. 마우스는 비숑 → 두 숫자 칸으로 천천히 ──
  await scene(browser, baseURL, 's1', PC, async (page, mark) => {
    await page.waitForURL(/\/today/)
    await page.locator('.jar').waitFor()
    await sleep(700); mark()
    await sleep(2500)
    await moveTo(page, '.jar-dog')
    await sleep(2500)
    await moveTo(page, '.jar-stats > div:nth-child(1)')
    await sleep(2500)
    await moveTo(page, '.jar-stats > div:nth-child(2)')
    await sleep(6000)
  })

  // ── 2. 폰 — 성분표 촬영 → 읽는 중(흉내, 4초) → 읽은 숫자 확인 → 제품 저장 ──
  await scene(browser, baseURL, 's2', PHONE, async (page, mark) => {
    await page.route('**/readLabel', async route => {
      await sleep(4200)
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ result: {
        productName: '네츄럴 발란스 오리지널 울트라', brand: null, target: '전연령', kind: 'feed',
        crudeProtein: 25, crudeFat: 10, crudeFiber: 2, crudeAsh: 6, moisture: 20, calcium: 0.7, phosphorus: 0.6,
        kcalPerKg: null, kcalUnitNote: null, readable: true, kcalEstimated: null, carbEstimated: null, existing: [],
        meta: { model: 'mock', fallback: false, inputTokens: 0, outputTokens: 0, ms: 4200, costKrw: 0 } } }) })
    })
    await page.goto(`/foods/scan?dog=${dogId}`)
    await page.locator('.drop').waitFor()
    await sleep(700); mark()
    await sleep(2000)
    await page.locator('input[type=file]').setInputFiles(LABEL_PHOTO)
    await page.getByLabel('제품 이름').waitFor({ timeout: 20_000 })
    await sleep(1500)
    await page.getByLabel('제품 이름').scrollIntoViewIfNeeded()
    await sleep(800)
    await scrollSlow(page, 520, 20, 70)
    await sleep(1200)
    await scrollSlow(page, 420, 16, 70)
    await sleep(1500)
    await page.getByRole('button', { name: '제품 저장' }).click()
    await page.getByRole('heading', { name: '제품을 등록했어요' }).waitFor()
    await sleep(3000)
  })

  // ── 3. PC — 식사 기록하기 → 로얄캐닌 80 g → 저장 → 홈 복귀, 사료통 차오르고 알갱이 떨어짐 (한 컨텍스트에서 한 번에) ──
  await scene(browser, baseURL, 's3', PC, async (page, mark) => {
    await page.waitForURL(/\/today/)
    await page.locator('.jar').waitFor()
    await sleep(700); mark()
    await sleep(1500)
    await moveTo(page, 'a:has-text("식사 기록하기")')
    await sleep(500)
    await page.getByRole('link', { name: '식사 기록하기' }).first().click()
    await page.waitForURL(/records\/new/)
    await sleep(900)
    await page.getByLabel(/제품 검색/).click()
    await page.getByLabel(/제품 검색/).pressSequentially('로얄', { delay: 160 })
    await sleep(900)
    await moveTo(page, 'button:has-text("로얄캐닌 미니 인도어 어덜트")')
    await page.getByRole('button', { name: '로얄캐닌 미니 인도어 어덜트', exact: true }).click()
    await sleep(700)
    await page.getByLabel(/준 양/).click()
    await page.getByLabel(/준 양/).pressSequentially('80', { delay: 220 })
    await sleep(1300)
    await moveTo(page, 'button[type=submit]')
    await sleep(400)
    await page.locator('button[type=submit]').click()
    await page.waitForURL(/\/today/)
    await page.locator('.jar').waitFor()
    await moveTo(page, '.jar-stats > div:nth-child(3)', 0, 160)
    await sleep(7000)
  })

  // ── 4. PC — 남은 열량 계산(간식 몇 개) + 계산 근거 펼치기 ──
  await scene(browser, baseURL, 's4', PC, async (page, mark) => {
    await page.waitForURL(/\/today/)
    await page.locator('.jar').waitFor()
    await sleep(700); mark()
    await sleep(1200)
    await page.locator('.jar-notes').scrollIntoViewIfNeeded()
    await sleep(600)
    await moveTo(page, '.treat-fit')
    await sleep(2500)
    await moveTo(page, 'details.basis > summary')
    await sleep(500)
    await page.locator('details.basis > summary').click()
    await sleep(800)
    await scrollSlow(page, 260, 14, 60)
    await sleep(5000)
  })

  // ── 5. PC — 숫자로 비교(사료 → 간식) → 조건으로 찾기 ──
  await scene(browser, baseURL, 's5', PC, async (page, mark) => {
    await page.goto(`/foods/compare?dog=${dogId}`)
    await page.locator('.compare-list li').first().waitFor()
    await sleep(700); mark()
    await sleep(2000)
    await scrollSlow(page, 420, 20, 60)
    await sleep(1500)
    await page.locator('.seg button', { hasText: '간식' }).click({ timeout: 8000 })
    await sleep(2200)
    await page.goto(`/foods/find?dog=${dogId}`)
    await page.locator('main').waitFor()
    await sleep(1200)
    // 성분 숫자로 거르면 시연 데이터엔 조단백 값이 없어 빈 목록이 된다 → 「열량 정보 있는 것만」 체크로 거르는 동작만 보여 준다
    await moveTo(page, 'label.check')
    await sleep(600)
    await page.locator('label.check input').click({ timeout: 8000 })
    await sleep(3200)
  })

  // ── 6. PC — 이번 주 통계(날마다 · 가족별) → 내 정보 가족 초대 코드 ──
  await scene(browser, baseURL, 's6', PC, async (page, mark) => {
    await page.goto(`/stats?dog=${dogId}`)
    await page.locator('main').waitFor()
    await sleep(900); mark()
    await sleep(2500)
    await scrollSlow(page, 380, 18, 70)
    await sleep(2500)
    await page.goto(`/me?dog=${dogId}`)
    await page.locator('.code-box').waitFor()
    await sleep(600)
    await moveTo(page, '.code-box')
    await sleep(4500)
  })

  // ── 7. PC — 위험 식품 고정 목록, 천천히 내려가기 ──
  await scene(browser, baseURL, 's7', PC, async (page, mark) => {
    await page.goto(`/foods/toxic?dog=${dogId}`)
    await page.locator('main').waitFor()
    await sleep(700); mark()
    await sleep(1500)
    await scrollSlow(page, 700, 30, 90)
    await sleep(1500)
  })
})
