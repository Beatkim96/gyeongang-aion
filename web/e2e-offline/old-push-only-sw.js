// 견강하게 서비스 워커 (2026-10-28 기능 3차 1·2) — 가족 알림(FCM 웹 푸시) 받기만 한다.
// 🔴 오프라인 캐시는 하지 않는다 (fetch 처리 없음) — 배포 직후 옛 화면이 남는 문제를 피하려고. firebase.json 에서 이 파일은 no-cache.
// 서버(notifyFamily)는 data 만 담아 보낸다 → 여기서 직접 알림을 띄운다. 외부 스크립트를 불러오지 않는다.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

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
