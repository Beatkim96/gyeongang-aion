// 끊긴 채 열어도 앱이 뜨는지 · 온라인이면 항상 최신인지 · 끄는 스위치 · 푸시 (2026-11-29). 실행: npm --prefix web run test:offline
// 설명: docs/ops/2026-11-29_오프라인_서비스워커.md 의 a~g 와 이름을 맞췄다
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test'
import { login, registerDog, reset } from '../e2e/helpers'
import { OUT, RECORDER } from './build'
import { RawBrowser } from './rawBrowser'
import { HostingServer } from './server'

const PORT = 5190
const ORIGIN = `http://127.0.0.1:${PORT}`
const OFFLINE = /인터넷 연결이 끊겼어요/
const OLD_SW = readFileSync(path.join(import.meta.dirname, 'old-push-only-sw.js'), 'utf8')
const server = new HostingServer(PORT)

type Build = 'A' | 'B' | 'C' | 'OFF'
const deploy = (b: Build) => { server.root = path.join(OUT, b) }
const manifest = (b: Build) => JSON.parse(readFileSync(path.join(OUT, b, 'offline-manifest.json'), 'utf8')) as { enabled: boolean; build: string; files: { url: string; sha256: string }[] }
const shown = (page: Page) => page.evaluate(() => (window as unknown as { __build?: string }).__build)
const pages = (page: Page) => page.evaluate(() => (window as unknown as { __pages?: Record<string, string> }).__pages ?? {})

async function offline(context: BrowserContext) { await server.down(); await context.setOffline(true) }
async function online(context: BrowserContext) { await server.up(); await context.setOffline(false) }

/** 이 브라우저에 저장된 것 — 상태 한 칸과 빌드별 파일 주소 */
const saved = (page: Page) => page.evaluate(async () => {
  const names = (await caches.keys()).sort()
  const res = await caches.match('/gg-offline-state', { cacheName: 'gg-app-state' })
  const files: Record<string, string[]> = {}
  for (const n of names) if (n !== 'gg-app-state') files[n] = (await (await caches.open(n)).keys()).map(r => new URL(r.url).pathname).sort()
  return { names, state: res ? (await res.json()) as { current: string; previous: string | null } : null, files }
})
const waitSaved = (page: Page, b: Build) =>
  expect.poll(async () => (await saved(page)).state?.current, { timeout: 30_000 }).toBe(manifest(b).build)

async function registrationId(page: Page, context: BrowserContext): Promise<string> {
  const cdp = await context.newCDPSession(page)
  const id = new Promise<string>(resolve => cdp.on('ServiceWorker.workerRegistrationUpdated', e => {
    const found = e.registrations.find(r => r.scopeURL === `${ORIGIN}/` && !r.isDeleted)
    if (found) resolve(found.registrationId)
  }))
  await cdp.send('ServiceWorker.enable')
  return id
}
/** 진짜 푸시처럼 서비스 워커를 깨워 전달한다 (크롬 개발자 도구의 「푸시」 단추와 같은 길) */
async function push(page: Page, context: BrowserContext, title: string) {
  const id = await registrationId(page, context)
  const cdp = await context.newCDPSession(page)
  await cdp.send('ServiceWorker.enable')
  await cdp.send('ServiceWorker.deliverPushMessage', { origin: ORIGIN, registrationId: id, data: JSON.stringify({ data: { title, body: '본문', link: '/stats', tag: title } }) })
}
/** 알림 누르기 — 창이 없을 때 여는 주소와, 창이 있을 때 옮기는 주소를 본다 (진짜 누르기는 시험에서 못 만들어 창 다루는 부분만 바꿔 끼운다) */
const clickNote = (sw: Worker, link: string) => sw.evaluate(async link => {
  const g = self as unknown as ServiceWorkerGlobalScope
  type Waitable = Event & { waitUntil: (p: Promise<unknown>) => void }
  const notification = { data: { link }, close: () => undefined }
  const run = async (windows: unknown[]) => {
    const went: string[] = []
    const real = { matchAll: Clients.prototype.matchAll, openWindow: Clients.prototype.openWindow }
    const win = { url: `${g.location.origin}/today`, focus: async () => undefined, navigate: async (u: string) => { went.push(`navigate ${u}`) } }
    Object.assign(Clients.prototype, { matchAll: async () => (windows.length ? [win] : []), openWindow: async (u: string) => { went.push(`open ${u}`) } })
    const event = new Event('notificationclick') as Waitable
    const waits: Promise<unknown>[] = []
    Object.defineProperties(event, { notification: { value: notification }, waitUntil: { value: (p: Promise<unknown>) => waits.push(p) } })
    g.dispatchEvent(event)
    await Promise.all(waits)
    Object.assign(Clients.prototype, real)
    return went
  }
  return [...await run([]), ...await run(['열린 창'])]
}, link)

async function checkPush(page: Page, context: BrowserContext, title: string) {
  await push(page, context, title)
  await expect.poll(() => server.shown, { timeout: 10_000 }).toContainEqual({ title, body: '본문', link: '/stats' })
  // 기록만: 목록에 없어도 시험은 통과한다 (원인을 모르는 현상이라 판정에 쓰지 않는다)
  const steps = () => server.pushSteps.filter(s => s.title === title).map(s => s.step)
  for (let i = 0; i < 30 && !steps().some(s => /list/i.test(s)); i++) await page.waitForTimeout(100)
  console.log(`[푸시] ${title}: ${['received', 'resolved', 'listed', 'notListed', 'listFailed'].map(s => `${s} ${steps().filter(x => x === s).length}`).join(' · ')}`)
  const sw = context.serviceWorkers().findLast(w => w.url() === `${ORIGIN}/firebase-messaging-sw.js`)!
  expect(await clickNote(sw, '/stats')).toEqual([`open ${ORIGIN}/stats`, `navigate ${ORIGIN}/stats`])
}

test.beforeEach(async () => {
  server.assetsLeft = Infinity
  server.pageDelayMs = 0
  server.pageStatus = 200
  server.stall = () => null
  server.hung = []
  server.override.clear()
  server.log = []
  server.shown = []
  server.pushSteps = []
  deploy('A')
  await server.up()
})
test.afterEach(async () => { await server.down() })

test('a1 로그인 안 한 사람: 첫 방문 한 번 → 끊고 새로 열기·새로고침·다른 화면 → 앱이 뜬다 (받는 용량도 잰다)', async ({ page, context }) => {
  await page.goto('/')
  await expect(page.locator('#root')).not.toBeEmpty()
  await page.waitForLoadState('load')
  await page.waitForTimeout(1000)
  // 첫 화면이 다 뜰 때까지는 등록도, 받기도 안 한다
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0)
  const before = server.bytes()
  const beforeCount = server.log.length
  await waitSaved(page, 'A')
  const extra = server.bytes() - before
  console.log(`[용량] 소개 화면 첫 방문 ${Math.round(before / 1000)} kB(${beforeCount}건) + 뒤에서 미리 받기 ${Math.round(extra / 1000)} kB(${server.log.length - beforeCount}건)`)
  expect(extra).toBeLessThan(1_000_000)
  // 목록과 저장된 것이 정확히 같다 — 글꼴·실험실·소개 화면 그림은 없다
  const s = await saved(page)
  expect(s.files[`gg-app-${manifest('A').build}`]).toEqual(manifest('A').files.map(f => f.url).sort())
  expect(s.files[`gg-app-${manifest('A').build}`].join()).not.toMatch(/woff|fonts-jua|CallLab|\/notebook-/)

  await offline(context)
  await page.close()
  const cold = await context.newPage()
  await cold.goto('/today')
  await cold.waitForURL(/\/login/)
  await expect(cold.getByRole('button', { name: /Google/ })).toBeVisible()
  expect(await shown(cold)).toBe('A')
  await cold.reload()
  await expect(cold.getByRole('button', { name: /Google/ })).toBeVisible()
  await cold.goto('/help?x=1#y')
  await expect(cold.getByRole('heading', { level: 1 })).toBeVisible()
  // 저장본에도 보안 머리글(CSP)이 그대로 붙는다
  const res = await cold.goto('/privacy')
  expect(res!.fromServiceWorker()).toBe(true)
  expect(res!.headers()['content-security-policy']).toContain("object-src 'none'")
  expect(res!.headers()['cross-origin-opener-policy']).toBe('same-origin-allow-popups')
})

for (const device of [
  { name: 'PC 크롬', ua: undefined },
  // 폰·사파리 UA 면 Firebase 로그인이 시작할 때 구글 스크립트를 먼저 부른다 — 끊겨 있을 때 거기서 안 멈추는지
  { name: '안드로이드 UA', ua: 'Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' },
  { name: '아이폰 UA', ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' },
]) {
  test.describe(() => {
    if (device.ua) test.use({ userAgent: device.ua })
    test(`a2 로그인한 사람(${device.name}): 끊고 /today 새로 열기·새로고침 → 오늘 화면 + 안내 + 저장된 강아지, 안 가 본 화면도 열린다`, async ({ page, context }) => {
      await reset()
      await login(page, 'off@example.com', '보호자')
      await registerDog(page, '보리')
      await expect(page.locator('.dog-card')).toContainText('보리')
      await waitSaved(page, 'A')
      const extra = server.log.filter(l => l.dest === 'empty')
      console.log(`[용량] 로그인 → 강아지 등록 → 홈까지 쓴 사람: 뒤에서 미리 받기 ${Math.round(extra.reduce((a, l) => a + l.bytes, 0) / 1000)} kB(${extra.length}건)`)
      await offline(context)
      await page.close()
      const cold = await context.newPage()
      await cold.goto('/today')
      await expect(cold.locator('.dog-card')).toContainText('보리', { timeout: 20_000 })
      await expect(cold.getByText(OFFLINE).first()).toBeVisible({ timeout: 20_000 })
      await expect(cold).toHaveURL(/\/today/)
      await cold.reload()
      await expect(cold.locator('.dog-card')).toContainText('보리', { timeout: 20_000 })
      // 사료통 그림이 실제로 그려진다 (깨진 그림 0개)
      await cold.waitForTimeout(1000)
      expect(await cold.evaluate(() => [...document.images].filter(i => i.complete && !i.naturalWidth && i.src.startsWith(location.origin)).map(i => i.src))).toEqual([])
      // 한 번도 안 가 본 기록 화면 조각도 미리 받아져 있다
      await cold.getByRole('link', { name: '식사 기록하기' }).first().click()
      await cold.waitForURL(/records\/new/)
      await expect(cold.getByRole('button', { name: '사람 음식' })).toBeVisible()
      expect((await pages(cold)).RecordNewPage).toBe('A')
      await online(context)
      await cold.goto('/today')
      await expect(cold.locator('.dog-card')).toContainText('보리')
      await expect(cold.getByText(OFFLINE)).toHaveCount(0, { timeout: 60_000 })
    })
  })
}

test('b 새 빌드를 배포하면 온라인에서는 바로 새 화면 (새로고침 한 번도 필요 없음) → 저장본도 새 빌드로, 전전 빌드는 지운다', async ({ page, context }) => {
  await page.goto('/')
  await waitSaved(page, 'A')
  deploy('B')
  await page.goto('/help')
  expect(await shown(page)).toBe('B') // 첫 열기에 바로
  expect((await pages(page)).HelpPage).toBe('B')
  const mark = server.bytes()
  await waitSaved(page, 'B')
  console.log(`[용량] 모든 화면 조각이 바뀐 배포 뒤 다시 받기 ${Math.round((server.bytes() - mark) / 1000)} kB`)
  let s = await saved(page)
  expect(s.state).toMatchObject({ current: manifest('B').build, previous: manifest('A').build })
  expect(s.names).toHaveLength(3) // 상태 + 지금 + 바로 전
  deploy('C')
  await page.goto('/help')
  expect(await shown(page)).toBe('C')
  await waitSaved(page, 'C')
  await expect.poll(async () => (await saved(page)).names).toEqual([`gg-app-${manifest('B').build}`, `gg-app-${manifest('C').build}`, 'gg-app-state'].sort())
  // 되돌린 배포(롤백)도 바로 — 바로 전 빌드라 다시 받을 것도 없다
  deploy('B')
  await page.goto('/help')
  expect(await shown(page)).toBe('B')
  await waitSaved(page, 'B')
  s = await saved(page)
  expect(s.state).toMatchObject({ current: manifest('B').build, previous: manifest('C').build })
  await offline(context)
  await page.goto('/terms')
  expect(await shown(page)).toBe('B')
  expect((await pages(page)).TermsPage).toBe('B')
})

test('b2 페이지가 5초 넘게 안 오면 저장본 → 늦게 온 것이 새 빌드면, 손대기 전일 때만 한 번 새로고침', async ({ page }) => {
  await page.goto('/help')
  await waitSaved(page, 'A')
  // 2초(느린 3G 수준)는 기다렸다가 새 화면
  deploy('B')
  server.pageDelayMs = 2000
  await page.goto('/help')
  expect(await shown(page)).toBe('B')
  await waitSaved(page, 'B')
  // 7초 → 5초에 저장본(B)이 뜨고, 새 페이지(C)가 도착하면 새로고침
  deploy('C')
  server.pageDelayMs = 7000
  const t = Date.now()
  const reloaded = page.waitForEvent('framenavigated', { predicate: () => Date.now() - t > 6000, timeout: 30_000 })
  await page.goto('/help')
  const waited = Date.now() - t
  expect(await shown(page)).toBe('B')
  expect(waited).toBeGreaterThan(4900)
  expect(waited).toBeLessThan(6500)
  server.pageDelayMs = 0 // 연결이 나아졌다
  await reloaded
  await expect.poll(() => shown(page).catch(() => '')).toBe('C')
  // 쓰는 중이면 새로고침하지 않는다
  await waitSaved(page, 'C')
  deploy('A')
  server.pageDelayMs = 7000
  await page.goto('/help')
  expect(await shown(page)).toBe('C')
  await page.keyboard.press('Tab')
  await page.waitForTimeout(4000)
  expect(await shown(page)).toBe('C')
})

test('c 새 빌드를 받는 도중 끊김 → 옛 빌드가 온전히 뜨고(섞임 없음), 다시 연결되면 이어 받아 새 빌드', async ({ page, context }) => {
  await page.goto('/help')
  await waitSaved(page, 'A')
  deploy('B')
  await page.goto('/help')
  expect(await shown(page)).toBe('B')
  server.assetsLeft = 12 // 미리 받기가 12개를 받고 나면 끊긴다
  const b = `gg-app-${manifest('B').build}`
  await expect.poll(async () => (await saved(page)).files[b]?.length ?? 0, { timeout: 20_000 }).toBeGreaterThan(5)
  await page.waitForTimeout(1500)
  const s = await saved(page)
  expect(s.files[b].length).toBeLessThan(manifest('B').files.length) // 정말 받다 말았다
  expect(s.state!.current).toBe(manifest('A').build)
  expect(s.files[`gg-app-${manifest('A').build}`]).toEqual(manifest('A').files.map(f => f.url).sort())

  await offline(context)
  await page.close()
  const cold = await context.newPage()
  for (const [url, name] of [['/help', 'HelpPage'], ['/terms', 'TermsPage'], ['/symptoms', 'SymptomsPage'], ['/login', 'LoginPage']]) {
    await cold.goto(url)
    await expect.poll(async () => (await pages(cold))[name]).toBe('A')
    expect(await shown(cold)).toBe('A')
    expect(new Set(Object.values(await pages(cold)))).toEqual(new Set(['A']))
  }

  await online(context)
  server.assetsLeft = Infinity
  server.log = []
  await cold.goto('/help')
  expect(await shown(cold)).toBe('B')
  await waitSaved(cold, 'B')
  const done = new Set(s.files[b])
  expect(server.log.filter(l => done.has(l.path) && l.path.startsWith('/assets/') && !l.path.includes('Help')).length).toBeLessThan(done.size) // 받은 것은 다시 안 받는다
  await offline(context)
  await cold.goto('/terms')
  expect(await shown(cold)).toBe('B')
})

test('c2 없어진 JS 주소에 HTML 이 오거나 내용이 목록과 다르면 저장하지 않는다 (옛 저장본 그대로)', async ({ page, context }) => {
  await page.goto('/help')
  await waitSaved(page, 'A')
  deploy('B')
  const terms = manifest('B').files.find(f => /TermsPage-.*\.js$/.test(f.url))!.url
  for (const bad of [{ type: 'text/html; charset=utf-8', body: '<!doctype html><div id="root"></div>' }, { type: 'text/javascript', body: 'console.log("다른 내용")' }]) {
    server.override.set(terms, bad)
    await page.goto('/help')
    const asked = () => server.log.filter(l => l.path === terms).length
    const from = asked()
    await expect.poll(asked, { timeout: 20_000 }).toBeGreaterThan(from)
    await page.waitForTimeout(1500)
    const s = await saved(page)
    expect(s.state!.current).toBe(manifest('A').build)
    expect(Object.values(s.files).flat()).not.toContain(terms)
  }
  // 고쳐지면 — 브라우저 캐시에 1년짜리로 남은 틀린 응답을 건너뛰고 받는다
  server.override.clear()
  await page.goto('/help')
  await waitSaved(page, 'B')
  // 목록 파일 자체가 없는 배포(기능 전으로 되돌림): index.html 이 와도 그대로 둔다
  server.override.set('/offline-manifest.json', { type: 'text/html', body: '<!doctype html>' })
  await page.goto('/help')
  await page.waitForTimeout(5000)
  expect((await saved(page)).state!.current).toBe(manifest('B').build)
  await offline(context)
  await page.goto('/terms')
  expect((await pages(page)).TermsPage).toBe('B')
})

test('d 배포 전부터 열어 둔 탭에서 화면 이동 — 저장본이 있으면 옛 조각 그대로, 없으면 지금처럼 한 번 새로고침해 새 화면', async ({ page, context }) => {
  // 저장본이 있는 탭
  await page.goto('/help')
  await waitSaved(page, 'A')
  deploy('B')
  const other = await context.newPage() // 다른 탭이 새 빌드를 받아도 바로 전 빌드(A)는 남아 있다
  await other.goto('/help')
  await waitSaved(other, 'B')
  const go = (p: Page, to: string) => p.evaluate(url => { history.pushState({}, '', url); dispatchEvent(new PopStateEvent('popstate')) }, to)
  await go(page, '/terms')
  await expect.poll(async () => (await pages(page)).TermsPage).toBe('A')
  expect(await shown(page)).toBe('A') // 새로고침 없이 같은 빌드
  // 두 번 더 배포돼 A 저장본이 지워진 뒤
  deploy('C')
  await other.goto('/help')
  await waitSaved(other, 'C')
  await expect.poll(async () => (await saved(other)).names).not.toContain(`gg-app-${manifest('A').build}`)
  // 브라우저 자체 캐시(/assets 는 1년)에 옛 조각이 남아 있으면 그걸로 같은 빌드 화면이 열린다
  await go(page, '/health')
  await expect.poll(async () => (await pages(page)).HealthInfoPage).toBe('A')
  expect(await shown(page)).toBe('A')
  // 거기에도 없으면 — 기존 STALE 처리(한 번 새로고침)로 최신 화면
  await (await context.newCDPSession(page)).send('Network.clearBrowserCache')
  await go(page, '/symptoms')
  await expect.poll(() => shown(page).catch(() => ''), { timeout: 15_000 }).toBe('C')
  await expect.poll(async () => (await pages(page).catch(() => ({} as Record<string, string>))).SymptomsPage).toBe('C')
  await expect(page).toHaveURL(/\/symptoms/)
})

test('d2 서비스 워커가 없던 때부터 열어 둔 탭 + 그 사이 다른 탭이 새 워커를 켬 → 화면 이동하면 새로고침돼 새 화면', async ({ page, context }) => {
  await page.route('**/firebase-messaging-sw.js', r => r.abort()) // 이 탭은 등록하지 못한 옛 탭
  await page.goto('/help')
  expect(await shown(page)).toBe('A')
  deploy('B')
  const other = await context.newPage()
  await other.goto('/help')
  await waitSaved(other, 'B')
  await page.evaluate(() => { history.pushState({}, '', '/terms'); dispatchEvent(new PopStateEvent('popstate')) })
  await expect.poll(() => shown(page).catch(() => ''), { timeout: 15_000 }).toBe('B')
  await expect(page).toHaveURL(/\/terms/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('e 끄는 스위치 배포 한 번 → 저장본 전부 삭제 · fetch 에 손 안 댐 · 푸시는 그대로, 다시 켜면 다시 된다', async ({ page, context }) => {
  await context.grantPermissions(['notifications'], { origin: ORIGIN })
  await page.goto('/help')
  await waitSaved(page, 'A')
  await page.evaluate(() => caches.open('다른-캐시')) // 우리 것이 아닌 캐시는 건드리지 않는다
  await checkPush(page, context, '끄기 전')

  expect(manifest('OFF')).toEqual({ enabled: false })
  deploy('OFF')
  await page.goto('/help') // 한 번 열기만 하면 된다
  expect(await shown(page)).toBe('OFF')
  await expect.poll(async () => (await saved(page)).names, { timeout: 30_000 }).toEqual(['다른-캐시'])
  await expect.poll(() => page.evaluate(async () => {
    const r = (await navigator.serviceWorker.getRegistration())!
    return !r.installing && !r.waiting && r.active?.state
  }), { timeout: 30_000 }).toBe('activated')
  const res = await page.goto('/terms')
  expect(res!.fromServiceWorker()).toBe(false)
  await page.waitForTimeout(4500) // 등록 + 부르기까지 지나도 다시 생기지 않는다
  expect((await saved(page)).names).toEqual(['다른-캐시'])
  await checkPush(page, context, '끈 뒤')
  await offline(context)
  await expect(page.goto('/help')).rejects.toThrow(/ERR_/) // 끈 상태 = 브라우저 기본 동작

  await online(context)
  deploy('C')
  await page.goto('/help')
  await waitSaved(page, 'C')
  await checkPush(page, context, '다시 켠 뒤')
})

test('f /__/auth · 다른 출처 · POST · 파일 주소에는 손대지 않는다, 끊겨도 앱 화면으로 바꿔치지 않는다', async ({ page, context }) => {
  await reset()
  await page.goto('/help')
  await waitSaved(page, 'A')
  const viaSw: string[] = []
  const seen: string[] = []
  context.on('response', r => { if (!r.request().serviceWorker()) { seen.push(r.url()); if (r.fromServiceWorker()) viaSw.push(r.url()) } })
  // 로그인(에뮬레이터 = 다른 출처 요청 여러 개) 전체를 서비스 워커가 켜진 채로
  await login(page, 'f@example.com', '보호자')
  await registerDog(page, '보리')
  await expect(page.locator('.dog-card')).toContainText('보리')
  expect(seen.some(u => u.includes(':9099/'))).toBe(true)
  expect(seen.some(u => u.includes(':8085/'))).toBe(true)
  expect(await page.evaluate(async () => (await fetch('/__/auth/iframe')).text())).toContain('AUTH-HANDLER')
  await page.evaluate(() => Promise.all([fetch('/today', { method: 'POST', body: 'x' }), fetch('/manifest.webmanifest'), fetch('/icons/favicon-64.png'), fetch('/today')]))
  const auth = await page.goto('/__/auth/handler?state=1')
  expect(auth!.fromServiceWorker()).toBe(false)
  expect(await page.title()).toBe('AUTH')
  const bad = viaSw.filter(u => !u.startsWith(`${ORIGIN}/assets/`) && !/^http:\/\/127\.0\.0\.1:5190\/(login|today|dogs)/.test(u))
  expect(bad).toEqual([])
  expect(viaSw.filter(u => u === `${ORIGIN}/today`)).toEqual([]) // 화면 열기가 아닌 요청(fetch '/today')은 그대로

  await page.goto('/help')
  const all = Object.values((await saved(page)).files).flat()
  expect(all.filter(u => u !== '/index.html' && !u.startsWith('/assets/'))).toEqual([])
  await offline(context)
  for (const url of ['/__/auth/handler', '/icons/icon-192.png', '/manifest.webmanifest']) {
    await expect(page.goto(url), url).rejects.toThrow(/ERR_/)
  }
})

test('g 옛 서비스 워커(푸시만)를 쓰던 기기 — 배포 뒤 한 번 열면 갱신되고, 등록·푸시는 이어지고, 끊겨도 열린다', async ({ page, context }) => {
  await context.grantPermissions(['notifications'], { origin: ORIGIN })
  server.override.set('/firebase-messaging-sw.js', { type: 'text/javascript', body: OLD_SW + RECORDER })
  await page.goto('/help')
  await page.evaluate(async () => { await navigator.serviceWorker.register('/firebase-messaging-sw.js'); await navigator.serviceWorker.ready })
  await checkPush(page, context, '옛 워커')
  const before = await registrationId(page, context)
  await page.waitForTimeout(5000) // 옛 워커는 「받아 둬」 메시지를 모른 척한다
  expect((await saved(page)).names).toEqual([])

  server.override.clear()
  deploy('B')
  await page.goto('/help')
  await waitSaved(page, 'B')
  expect(await registrationId(page, context)).toBe(before) // 같은 등록 = 푸시 구독(토큰)이 그대로 이어진다
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(1)
  await checkPush(page, context, '새 워커')
  await offline(context)
  await page.goto('/terms')
  expect((await pages(page)).TermsPage).toBe('B')
})

test('h 개발 흐름: 새 워커의 알림 부분은 옛 워커와 글자까지 같다', () => {
  const tail = (s: string) => { const t = s.replaceAll('\r\n', '\n'); return t.slice(t.indexOf("self.addEventListener('push'")) }
  const now = readFileSync(path.join(import.meta.dirname, '../public/firebase-messaging-sw.js'), 'utf8')
  expect(tail(now)).toBe(tail(OLD_SW))
})

// ---- 멈춘 연결 (STALL_MS) ----
const SW_PATH = '/firebase-messaging-sw.js'
/** 시험에서만: 60초 제한을 짧게 바꾼 워커를 준다 (나머지는 글자까지 같다) */
function shortLimit(ms: number) {
  const real = readFileSync(path.join(OUT, 'A', SW_PATH), 'utf8')
  const body = real.replace('const STALL_MS = 60000', `const STALL_MS = ${ms}`)
  if (body === real) throw new Error('STALL_MS 줄을 찾지 못했다')
  server.override.set(SW_PATH, { type: 'text/javascript', body })
}
const syncLocked = (page: Page) => page.evaluate(async () => ((await navigator.locks.query()).held ?? []).some(l => l.name === 'gg-app-sync'))
/** 저장본 A 가 온전하고, 끊긴 채 열면 전부 A 조각만 쓴다 */
async function expectOnlyA(page: Page, context: BrowserContext) {
  const s = await saved(page)
  expect(s.state!.current).toBe(manifest('A').build)
  expect(s.files[`gg-app-${manifest('A').build}`]).toEqual(manifest('A').files.map(f => f.url).sort())
  await offline(context)
  const cold = await context.newPage()
  for (const [url, name] of [['/help', 'HelpPage'], ['/terms', 'TermsPage'], ['/login', 'LoginPage']]) {
    await cold.goto(url)
    await expect.poll(async () => (await pages(cold))[name]).toBe('A')
    expect(await shown(cold)).toBe('A')
    expect(new Set(Object.values(await pages(cold)))).toEqual(new Set(['A']))
  }
  await cold.close()
  await online(context)
}

for (const mode of ['silent', 'body'] as const) {
  test(`i1 받던 파일 하나가 영영 안 끝남(${mode === 'silent' ? '머리글도 안 옴' : '머리글 뒤 본문이 멈춤'}) — 진짜 60초 뒤 포기, 옛 빌드 온전, 다음에 이어 받아 새 빌드`, async ({ page, context }) => {
    test.setTimeout(240_000)
    await page.goto('/help')
    await waitSaved(page, 'A')
    deploy('B')
    const terms = manifest('B').files.find(f => /TermsPage-.*\.js$/.test(f.url))!.url
    server.stall = (p, dest) => (p === terms && dest === 'empty' ? mode : null)
    await page.goto('/help')
    expect(await shown(page)).toBe('B')
    await expect.poll(() => server.hung.length, { timeout: 20_000 }).toBe(1)
    expect(await syncLocked(page)).toBe(true) // 기다리는 동안엔 받기가 잡혀 있다
    expect((await saved(page)).state!.current).toBe(manifest('A').build)
    await expect.poll(() => server.hung[0].ms, { timeout: 80_000 }).not.toBeNull()
    console.log(`[멈춤] ${mode}: ${server.hung[0].ms}ms 뒤에 브라우저가 포기`)
    expect(server.hung[0].ms).toBeGreaterThan(59_000)
    expect(server.hung[0].ms).toBeLessThan(65_000)
    await expect.poll(() => syncLocked(page), { timeout: 5_000 }).toBe(false) // 놓아줬다
    const b = `gg-app-${manifest('B').build}`
    expect((await saved(page)).files[b]).not.toContain(terms) // 반쯤 온 파일은 저장하지 않는다
    await expectOnlyA(page, context)

    server.stall = () => null
    await page.goto('/help')
    expect(await shown(page)).toBe('B')
    await waitSaved(page, 'B')
    const s = await saved(page)
    expect(s.state).toMatchObject({ current: manifest('B').build, previous: manifest('A').build })
    expect(s.files[b]).toEqual(manifest('B').files.map(f => f.url).sort())
    expect(server.hung).toHaveLength(1)
    await offline(context)
    await page.goto('/terms')
    await expect.poll(async () => (await pages(page)).TermsPage).toBe('B')
  })
}

test('i2 목록 · index.html · 파일 세 개가 한꺼번에 멈춰도 같다 (제한만 3초로 줄인 워커)', async ({ page, context }) => {
  test.setTimeout(180_000)
  shortLimit(3000)
  await page.goto('/help')
  await waitSaved(page, 'A')
  deploy('B')
  // /help 화면이 직접 쓰지 않는 파일만 — 화면이 직접 부른 파일은 제한 없이 기다린다(브라우저 기본과 같다)
  const three = new Set(manifest('B').files.filter(f => /\/(Terms|Symptoms|Login)Page-.*\.js$/.test(f.url)).map(f => f.url))
  expect(three.size).toBe(3)
  const cases: [string, (p: string) => boolean, number][] = [
    ['파일 세 개', p => three.has(p), 3], // 맨 먼저 — index.html 은 목록 맨 끝이라, 나중에 하면 파일은 이미 다 받아져 있다
    ['목록', p => p === '/offline-manifest.json', 1],
    ['index.html', p => p === '/index.html', 1],
  ]
  for (const [name, hit, count] of cases) for (const mode of ['silent', 'body'] as const) {
    server.hung = []
    server.stall = (p, dest) => (dest === 'empty' && hit(p) ? mode : null)
    await page.goto('/help')
    await expect.poll(() => server.hung.length > 0 && server.hung.every(h => h.ms !== null), { timeout: 20_000 }).toBe(true)
    await expect.poll(() => syncLocked(page), { timeout: 5_000 }).toBe(false)
    console.log(`[멈춤·짧게] ${name} ${mode}: ${server.hung.map(h => h.ms).join(' · ')}ms`)
    expect(server.hung).toHaveLength(count)
    for (const h of server.hung) { expect(h.ms).toBeGreaterThan(2800); expect(h.ms).toBeLessThan(5000) }
    expect((await saved(page)).state!.current).toBe(manifest('A').build)
  }
  server.stall = () => null
  await expectOnlyA(page, context)
  await page.goto('/help')
  await waitSaved(page, 'B')
})

for (const { name, limit, min, max } of [
  // 5초(PAGE_WAIT) + 제한 + 크로미움이 쉬는 워커를 끄기까지(약 30초)
  { name: '진짜 60초', limit: 60_000, min: 65_000, max: 130_000 },
  { name: '제한만 3초로 줄인 워커', limit: 3000, min: 8000, max: 60_000 },
]) {
  test(`i3 저장본을 연 뒤 페이지가 영영 안 옴(${name}) — 워커가 놓여서 꺼지고, 다음에 열면 최신`, async () => {
    test.setTimeout(240_000)
    if (limit !== 60_000) shortLimit(limit)
    const browser = await RawBrowser.launch(mkdtempSync(path.join(tmpdir(), 'gg-')))
    try {
      const build = () => browser.eval<string>('window.__build')
      const current = () => browser.eval<string | undefined>(`caches.match('/gg-offline-state', { cacheName: 'gg-app-state' }).then(r => r && r.json()).then(s => s && s.current)`)
      await browser.goto(`${ORIGIN}/help`)
      await expect.poll(() => current().catch(() => ''), { timeout: 30_000 }).toBe(manifest('A').build)
      server.stall = p => (p === '/terms' ? 'silent' : null)
      const t = Date.now()
      await browser.goto(`${ORIGIN}/terms`)
      await expect.poll(() => browser.eval<string>('location.pathname + window.__pages?.TermsPage').catch(() => ''), { timeout: 15_000 }).toBe('/termsA')
      const opened = Date.now() - t
      expect(opened).toBeGreaterThan(4900)
      // 디버거를 안 붙인 워커가 스스로 꺼지는 때
      await expect.poll(() => browser.stoppedAfter(t), { timeout: max }).not.toBeNull()
      const stopped = browser.stoppedAfter(t)! - t
      await expect.poll(() => server.hung.length > 0 && server.hung.every(h => h.ms !== null), { timeout: 5_000 }).toBe(true)
      console.log(`[멈춤·페이지] ${name}: 저장본 ${opened}ms · 워커 꺼짐 ${stopped}ms · 멈춘 요청 끊김 ${server.hung.map(h => h.ms).join(' · ')}ms`)
      expect(stopped).toBeGreaterThan(min)
      expect(stopped).toBeLessThan(max)
      expect(await build()).toBe('A') // 떠 있는 화면은 그대로
      expect(await current()).toBe(manifest('A').build)
      server.stall = () => null
      deploy('B')
      await browser.goto(`${ORIGIN}/terms`)
      await expect.poll(() => build().catch(() => '')).toBe('B')
      await expect.poll(() => current().catch(() => ''), { timeout: 30_000 }).toBe(manifest('B').build)
    } finally { await browser.close() }
  })
}

test('j 페이지가 서버 오류(5xx)로 오면 저장본, 404 는 그대로, 저장본이 없으면 오류 그대로 → 고쳐지면 바로 새 화면', async ({ page, context }) => {
  await page.goto('/help')
  await waitSaved(page, 'A')
  deploy('B')
  for (const status of [500, 503]) {
    server.pageStatus = status
    const res = await page.goto('/terms')
    expect(res!.fromServiceWorker()).toBe(true)
    expect(res!.status()).toBe(200)
    await expect.poll(async () => (await pages(page)).TermsPage).toBe('A')
    expect(await shown(page)).toBe('A')
    expect(new Set(Object.values(await pages(page)))).toEqual(new Set(['A']))
    await page.waitForTimeout(4500) // 받기가 돌아도 오류 페이지로 저장본을 바꾸지 않는다
    expect((await saved(page)).state!.current).toBe(manifest('A').build)
  }
  server.pageStatus = 404
  expect((await page.goto('/terms'))!.status()).toBe(404)
  server.pageStatus = 503
  await page.evaluate(async () => { for (const n of await caches.keys()) await caches.delete(n) })
  expect((await page.goto('/terms'))!.status()).toBe(503)
  await expect(page.locator('body')).toHaveText('SERVER-ERROR')
  server.pageStatus = 200
  await page.goto('/terms')
  expect(await shown(page)).toBe('B')
  await waitSaved(page, 'B')
  await offline(context)
  await page.goto('/help')
  expect(await shown(page)).toBe('B')
})

test('k 저장본이 깨져 흰 화면인 기기 — 켜진 채로는 안 낫고, 끄는 배포 뒤 두 번째 열기부터 정상', async ({ page }) => {
  await page.goto('/help')
  await waitSaved(page, 'A')
  const entry = /src="(\/assets\/[^"]+\.js)"/.exec(readFileSync(path.join(OUT, 'A', 'index.html'), 'utf8'))![1]
  await page.evaluate(async ({ entry, name }) => {
    await (await caches.open(name)).put(entry, new Response('/* 깨짐 */', { headers: { 'content-type': 'text/javascript' } }))
  }, { entry, name: `gg-app-${manifest('A').build}` })
  const blank = () => page.evaluate(() => !(window as unknown as { __build?: string }).__build && !document.getElementById('root')!.childElementCount)
  for (let i = 0; i < 2; i++) { // 비교용: 켜진 채로는 다시 열어도 흰 화면
    await page.goto('/help')
    await page.waitForTimeout(3000)
    expect(await blank()).toBe(true)
  }
  // 진짜 「끄는 배포」처럼: 화면 파일 이름은 그대로고 워커와 목록만 바뀐다
  server.override.set(SW_PATH, { type: 'text/javascript', body: readFileSync(path.join(OUT, 'OFF', SW_PATH), 'utf8') })
  server.override.set('/offline-manifest.json', { type: 'application/json', body: '{"enabled":false}' })
  const t = Date.now()
  await page.goto('/help')
  await page.waitForTimeout(1000)
  const firstBlank = await blank()
  await expect.poll(async () => (await saved(page)).names, { timeout: 30_000 }).toEqual([])
  console.log(`[깨진 저장본] 끈 배포 뒤 첫 열기: ${firstBlank ? '흰 화면' : '정상'} · 저장본이 지워진 것을 본 때 ${Date.now() - t}ms`)
  const res = await page.goto('/help') // 두 번째 열기
  expect(res!.fromServiceWorker()).toBe(false)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await shown(page)).toBe('A')
})

for (const signedIn of [false, true]) {
  test(`l 브라우저를 완전히 껐다가 끊긴 채 다시 켜기 (${signedIn ? '로그인한 사람' : '로그인 안 한 사람'})`, async ({ playwright }) => {
    // 짧은 이름: 프로필 경로가 길면 윈도 260자 제한에 걸려 크로미움이 Cache Storage 를 못 연다
    const profile = mkdtempSync(path.join(tmpdir(), 'gg-'))
    const launch = (isOffline: boolean) => playwright.chromium.launchPersistentContext(profile, { channel: 'chromium', baseURL: ORIGIN, viewport: { width: 420, height: 900 }, offline: isOffline })
    const processId = async (c: BrowserContext) => {
      const cdp = await c.browser()!.newBrowserCDPSession()
      const { processInfo } = await cdp.send('SystemInfo.getProcessInfo')
      return processInfo.find(p => p.type === 'browser')!.id
    }
    const alive = (pid: number) => { try { process.kill(pid, 0); return true } catch { return false } } // 신호 0 = 있는지만 본다
    let context = await launch(false)
    try {
      let page = context.pages()[0]
      if (signedIn) {
        await reset()
        await login(page, 'restart@example.com', '보호자')
        await registerDog(page, '보리')
        await expect(page.locator('.dog-card')).toContainText('보리')
      } else await page.goto('/help')
      await waitSaved(page, 'A')
      const pid = await processId(context)
      expect(alive(pid)).toBe(true)
      await context.close()
      await expect.poll(() => alive(pid), { timeout: 10_000 }).toBe(false) // 정말 프로세스까지 꺼졌다

      await server.down()
      context = await launch(true)
      const leaked: string[] = [] // 에뮬레이터는 켜져 있으니, 끊긴 동안 거기서 답이 오지 않았는지도 본다
      context.on('response', r => { if (!r.url().startsWith(ORIGIN)) leaked.push(r.url()) })
      page = context.pages()[0]
      const res = await page.goto('/today')
      expect(res!.fromServiceWorker()).toBe(true)
      if (signedIn) {
        await expect(page.locator('.dog-card')).toContainText('보리', { timeout: 20_000 })
        await expect(page.getByText(OFFLINE).first()).toBeVisible({ timeout: 20_000 })
        await expect(page).toHaveURL(/\/today/)
      } else {
        await page.waitForURL(/\/login/)
        await expect(page.getByRole('button', { name: /Google/ })).toBeVisible()
      }
      expect(await shown(page)).toBe('A')
      await page.goto('/terms')
      await expect.poll(async () => (await pages(page)).TermsPage).toBe('A')
      expect(leaked).toEqual([])
    } finally {
      await context.close()
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
    }
  })
}
