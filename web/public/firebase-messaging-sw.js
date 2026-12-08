// 견강하게 서비스 워커 — ① 가족 알림(FCM 웹 푸시) 받기 (2026-10-28) ② 인터넷이 끊겨도 앱 열기 (2026-11-29)
// 범위 '/' 에는 서비스 워커를 하나만 둘 수 있어서(둘을 등록하면 서로 덮어쓴다) 한 파일에 둔다. firebase.json 에서 이 파일은 no-cache.
//
// 🔄 바뀐 결정: 2026-10-28 엔 「오프라인 캐시는 하지 않는다 — 배포 직후 옛 화면이 남는 문제를 피하려고」였다.
// 2026-11-29 진기 요청(끊긴 채 열어도 메인 화면)으로 켜되, 그 문제는 이렇게 막는다:
//   - 페이지는 항상 네트워크 먼저. 저장본은 연결 실패·서버 오류(5xx)·5초 무응답일 때만
//   - 저장본 = 한 빌드의 HTML + 파일 묶음. offline-manifest.json(빌드가 만든 목록)대로 전부 받아 sha256 이 맞을 때만 「지금 쓰는 빌드」를 바꾼다
//     → 받다 실패하면 이전 묶음이 그대로 남고, 두 빌드가 섞이지 않는다. 바로 전 빌드까지는 남긴다(열어 둔 탭이 옛 조각을 찾을 때)
//   - 받기는 설치(install)가 아니라 화면이 다 뜬 뒤 페이지가 부를 때만 → 받기가 실패해도 푸시·이 파일 갱신은 안 막힌다
// 끄는 방법·자세한 설명: docs/ops/2026-11-29_오프라인_서비스워커.md · 시험: npm --prefix web run test:offline
// 서버(notifyFamily)는 data 만 담아 보낸다 → 여기서 직접 알림을 띄운다. 외부 스크립트를 불러오지 않는다.

// 🔴 오프라인 기능 끄는 스위치 — false 로 바꿔 배포하면 저장본을 지우고 fetch 에 손대지 않는다. 푸시는 그대로.
// 빌드(web/offlineManifest.ts)도 이 줄을 읽는다 → 줄 모양을 바꾸지 말 것
const OFFLINE_APP = true

const PREFIX = 'gg-app-' // 이 이름으로 시작하는 캐시만 만들고 지운다
const STATE_CACHE = 'gg-app-state'
const STATE_URL = '/gg-offline-state' // 캐시 안에서만 쓰는 열쇠 (서버에 없는 주소)
const SHELL_URL = '/index.html'
const MANIFEST_URL = '/offline-manifest.json'
// 응답 머리글이 5초 안에 안 오면 저장본을 연다. HTML 은 1KB 라 왕복 4번(DNS·TCP·TLS·요청)이 거의 전부인데,
// 느린 3G(왕복 0.4초)도 2초 안쪽 → 두 배 넘게 여유를 둬서 「느릴 뿐인 온라인」이 옛 화면을 받는 일을 줄인다
const PAGE_WAIT_MS = 5000
// 연결은 떠 있는데 응답이 없을 때 워커를 끝없이 붙잡지 않게 — 받기 한 건, 늦은 페이지 기다리기 한 번의 상한.
// 30초면 느린 폰에서 제일 큰 조각을 매번 못 받을 수 있어 60초. 못 받으면 이전 저장본을 그대로 쓰고 다음에 이어 받는다
const STALL_MS = 60000
// 오래된 브라우저엔 AbortSignal.timeout 이 없다 → 그때는 제한 없이 받는다 (없다고 받기 자체가 실패하면 안 된다)
const fetchLimited = (url, options) => fetch(url, AbortSignal.timeout ? { ...options, signal: AbortSignal.timeout(STALL_MS) } : options)

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil((async () => {
  // 껐으면 지운다. 지우기가 실패해도 푸시는 켜져야 하므로 오류는 삼킨다 (다음에 페이지를 열 때 또 지운다)
  if (!OFFLINE_APP) await dropCaches([]).catch(() => undefined)
  await self.clients.claim()
})()))

// ---- 인터넷이 끊겨도 앱 열기 ----
if (OFFLINE_APP) self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  // 다른 출처(Firestore·Storage·함수·구글)와 로그인(/__/auth)은 respondWith 를 안 불러 브라우저가 평소대로 처리한다
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__/')) return
  if (request.mode === 'navigate') {
    // 점이 든 주소(/icons/x.png 등)는 화면이 아니라 파일이다
    if (url.pathname === SHELL_URL || !/\.[^/]*$/.test(url.pathname)) event.respondWith(openPage(event))
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(openAsset(request))
  }
})

self.addEventListener('message', event => {
  if (!event.data || event.data.type !== 'gg-sync') return
  const job = OFFLINE_APP ? syncBuild : () => dropCaches([])
  event.waitUntil(locked(job).catch(e => console.warn('오프라인용 파일 저장 실패 — 이전 저장본을 그대로 쓴다', e)))
})

/** 페이지 열기 — 네트워크 먼저. 여기서는 아무것도 저장하지 않는다 */
async function openPage(event) {
  const network = fetch(event.request)
  let timer
  const late = new Promise(resolve => { timer = setTimeout(() => resolve('late'), PAGE_WAIT_MS) })
  const first = await Promise.race([network.catch(() => 'failed'), late])
  clearTimeout(timer)
  if (first instanceof Response && first.status < 500) return first
  const state = await readState()
  const shell = state && await caches.match(SHELL_URL, { cacheName: PREFIX + state.current, ignoreVary: true }).catch(() => undefined)
  if (!shell) return first instanceof Response ? first : network
  if (first === 'late') {
    const giveUp = new Promise(resolve => setTimeout(resolve, STALL_MS))
    event.waitUntil(Promise.race([tellIfNewer(event, network, state.html).catch(() => undefined), giveUp]))
  }
  return shell
}

/** 5초를 넘겨 저장본을 연 뒤 진짜 응답이 왔는데 다른 빌드면 그 탭에 알린다 (lib/offlineApp.ts 가 손대기 전이면 한 번 새로고침) */
async function tellIfNewer(event, network, shownHtml) {
  const res = await network
  if (!isFile(res, SHELL_URL)) return
  const html = await sha256(await res.arrayBuffer())
  if (html === shownHtml) return
  const client = await self.clients.get(event.resultingClientId)
  if (client) client.postMessage({ type: 'gg-newer-page', html })
}

/** 앱 파일 — 이름에 해시가 있어 같은 이름이면 같은 내용이다. 저장된 것은 전부 sha256 을 확인한 것. 없으면 네트워크 결과 그대로
 *  (배포로 없어진 옛 조각은 여기서도 실패로 남는다 → lazyPage 의 「한 번 새로고침」이 평소대로 처리) */
async function openAsset(request) {
  const saved = await caches.match(request.url, { ignoreVary: true }).catch(() => undefined)
  return saved || fetch(request)
}

/** 새 빌드를 통째로 받아 확인한 뒤에만 「지금 쓰는 빌드」를 바꾼다. 중간에 실패하면 던지고 끝 — 받은 조각은 남겨 다음에 이어 받는다 */
async function syncBuild() {
  const res = await fetchLimited(MANIFEST_URL, { cache: 'no-cache' })
  if (!isFile(res, MANIFEST_URL)) return // 목록이 없으면 Hosting 은 index.html 을 준다 → 모르는 것이니 그대로 둔다
  const manifest = await res.json()
  if (manifest.enabled === false) return dropCaches([]) // 스위치를 끈 배포 — 새 워커로 바뀌기 전이라도 바로 지운다
  const { build, files } = manifest
  const shell = files.find(f => f.url === SHELL_URL)
  if (!/^[0-9a-f]{16}$/.test(build) || !shell) throw new Error('목록 모양이 다르다')
  const old = await readState()
  const inUse = old ? [old.current, old.previous] : []
  await dropCaches([build, ...inUse]) // 받다 만 채 버려진 빌드만 지워진다
  const name = PREFIX + build
  const todo = await missing(name, files)
  if (todo.length) {
    const cache = await caches.open(name)
    try {
      const worker = async () => { for (let f = todo.shift(); f; f = todo.shift()) await saveFile(cache, f) }
      await Promise.all([worker(), worker(), worker()])
    } catch (e) {
      todo.length = 0 // 하나라도 실패하면 나머지 줄도 멈춘다
      // 저장 공간이 모자라면 받다 만 것을 지워 자리를 돌려준다 (쓰고 있는 빌드는 건드리지 않는다)
      if (e && e.name === 'QuotaExceededError' && !inUse.includes(build)) await caches.delete(name)
      throw e
    }
    if ((await missing(name, files)).length) throw new Error('다 안 받아졌다')
  }
  if (old && old.current === build) return
  const state = { current: build, previous: old ? old.current : null, html: shell.sha256 }
  // 한 칸을 한 번에 바꿔 쓴다 — 이 줄 전까지는 이전 빌드, 이 줄 뒤로는 새 빌드
  await (await caches.open(STATE_CACHE)).put(STATE_URL, new Response(JSON.stringify(state)))
  await dropCaches([state.current, state.previous])
}

async function missing(name, files) {
  const keys = await (await caches.open(name)).keys()
  const have = new Set(keys.map(r => new URL(r.url).pathname))
  return files.filter(f => !have.has(f.url))
}

/** 한 파일 — 이전 빌드 저장본 → 브라우저 캐시 → 서버 순서로 찾고, 종류와 sha256 이 목록과 같은 것만 저장한다 */
async function saveFile(cache, file) {
  const tries = file.url === SHELL_URL
    ? [() => fetchLimited(file.url, { cache: 'no-store' })]
    : [
        () => caches.match(file.url, { ignoreVary: true }),
        () => fetchLimited(file.url, { priority: 'low' }),
        // 배포 틈에 「없는 파일 → index.html」이 브라우저 캐시에 1년짜리로 남았을 수 있다 → 캐시를 건너뛰고 한 번 더
        () => fetchLimited(file.url, { cache: 'reload', priority: 'low' }),
      ]
  for (const load of tries) {
    const res = await load()
    if (!res || !isFile(res, file.url)) continue
    const copy = res.clone() // 응답 머리글(CSP 등)도 그대로 저장된다
    if (await sha256(await res.arrayBuffer()) !== file.sha256) continue
    await cache.put(file.url, copy)
    return
  }
  throw new Error(`목록과 다른 파일: ${file.url}`)
}

const TYPES = { html: 'text/html', js: 'javascript', css: 'text/css', json: 'application/json', webp: 'image/webp' }
/** 우리 서버가 준 정상 파일인가 — 오류·리디렉션·「JS 주소인데 HTML」을 거른다 */
function isFile(res, path) {
  const want = TYPES[path.split('.').pop()]
  return res.status === 200 && res.type === 'basic' && !res.redirected && !!want && (res.headers.get('content-type') || '').includes(want)
}

async function sha256(buffer) {
  const hash = await crypto.subtle.digest('SHA-256', buffer)
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('')
}

async function readState() {
  try {
    const res = await caches.match(STATE_URL, { cacheName: STATE_CACHE })
    return res ? await res.json() : null
  } catch (e) { return null }
}

/** 우리 캐시 중 남길 빌드만 빼고 지운다. 남길 게 없으면 상태까지 전부 (다른 이름의 캐시는 건드리지 않는다) */
async function dropCaches(builds) {
  const keep = new Set(builds.filter(Boolean).map(b => PREFIX + b))
  if (keep.size) keep.add(STATE_CACHE)
  const names = await caches.keys()
  await Promise.all(names.filter(n => n.startsWith(PREFIX) && !keep.has(n)).map(n => caches.delete(n)))
}

/** 탭 여러 개 · 워커가 바뀌는 순간에도 받기는 한 번에 하나만. 이미 하는 중이면 건너뛴다 */
let busy = false
async function locked(job) {
  if (navigator.locks) return navigator.locks.request('gg-app-sync', { ifAvailable: true }, lock => (lock ? job() : undefined))
  if (busy) return undefined
  busy = true
  try { return await job() } finally { busy = false }
}

// ---- 가족 알림 (2026-10-28 그대로) ----
self.addEventListener('push', event => {
  let payload = {}
  try { payload = event.data ? event.data.json() : {} } catch (e) { payload = {} }
  const data = payload.data || {}
  const note = payload.notification || {}
  const title = data.title || note.title || '견강하게'
  const body = data.body || note.body || ''
  const link = data.link || '/today'
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || undefined,
    data: { link },
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const raw = (event.notification.data && event.notification.data.link) || '/today'
  // 우리 사이트 안 주소만 연다
  const url = new URL(raw, self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of all) {
      if (new URL(client.url).origin === url.origin && 'navigate' in client) {
        await client.focus()
        return client.navigate(url.href)
      }
    }
    return self.clients.openWindow(url.href)
  })())
})
