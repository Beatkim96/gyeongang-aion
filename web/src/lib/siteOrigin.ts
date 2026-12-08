// 공식 주소 (2026-12-04 진기가 가비아에서 gyeongang.com 구매 · Firebase Hosting 연결)
// 옛 주소(gyeongang-164e8.web.app)로 들어오면 같은 경로로 공식 주소에 넘긴다.
// 🔴 firebaseapp.com 은 넘기지 않는다 — 옛 번들이 남은 탭의 구글 로그인 창이 그 주소의 /__/auth 를 쓴다 (새 번들은 gyeongang.com/__/auth, firebaseConfig.ts)
// 🔴 넘기기는 HTTPS 인증서가 나온 뒤에 배포한다 (Prom 때 교훈: 인증서 전에 바꾸면 안 열림)
//
// 주소가 다르면 브라우저 저장소(IndexedDB · 서비스 워커 · 푸시 구독)가 따로다. 그냥 넘기면 옛 주소에 이런 게 갇힌다 (12/4 검토):
//   - 아직 서버에 안 올라간 기록 → 올라갈 때까지 기다리고, 안 올라가면 이번엔 넘기지 않는다
//   - 푸시 구독 → 새 주소에서 알림을 켜면 같은 폰에 알림이 두 번 온다. 구독을 끊는다 (죽은 토큰 문서는 서버가 다음 발송 때 지운다)
//   - 오프라인 저장본 · Firestore 캐시 · 로그인 → 지운다 (처리방침 7항: 브라우저에 남는 사본)
//   - 인터넷이 끊겼으면 넘기지 않는다 (넘기면 브라우저 오류 화면) — 옛 저장본으로 그대로 쓴다
export const SITE_ORIGIN = 'https://gyeongang.com'
const OLD_HOSTS = ['gyeongang-164e8.web.app']
/** 넘어온 사람에게 한 번 안내하려고 붙이는 표시 */
export const MOVED_PARAM = 'moved'
const MOVED_KEY = 'gg:moved'
/** 안 올라간 기록을 기다리는 상한 · 정리 상한 */
export const PENDING_WAIT_MS = 8000
export const CLEANUP_WAIT_MS = 6000

/** 넘길 주소 — 옛 주소면 공식 주소의 같은 경로 · 쿼리 · #, 아니면 null (localhost · 공식 주소 · firebaseapp.com · 미리보기 채널) */
export function canonicalUrl(href: string): string | null {
  let url: URL
  try { url = new URL(href) } catch { return null }
  if (!OLD_HOSTS.includes(url.hostname)) return null
  if (url.pathname.startsWith('/__/')) return null // Firebase 예약 경로(로그인 등)는 그대로
  return SITE_ORIGIN + url.pathname + url.search + url.hash
}

/** 넘길 주소에 「넘어옴」 표시를 붙인다 */
export function withMovedMark(next: string): string {
  const url = new URL(next)
  url.searchParams.set(MOVED_PARAM, '1')
  return url.href
}

export type MoveDeps = {
  href: string
  online: boolean
  /** 지난번에 로그인돼 있었나 — 아니면 올릴 기록도 없으니 Firebase 를 불러오지 않는다 */
  wasSignedIn: boolean
  /** 안 올라간 기록이 다 올라갔으면 true */
  pendingDone: () => Promise<boolean>
  /** 옛 주소에 남은 것 정리 (실패해도 넘긴다) */
  cleanup: () => Promise<void>
  replace: (url: string) => void
}

/** 옛 주소면 정리하고 넘긴다. 'stay' 면 이 주소에서 앱을 그대로 띄운다 */
export async function moveIfOldAddress(d: MoveDeps): Promise<'stay' | 'moved'> {
  const next = canonicalUrl(d.href)
  if (!next) return 'stay'
  if (!d.online) return 'stay'
  if (d.wasSignedIn && !(await d.pendingDone().catch(() => false))) return 'stay'
  await Promise.race([d.cleanup().catch(() => undefined), new Promise(resolve => setTimeout(resolve, CLEANUP_WAIT_MS))])
  d.replace(withMovedMark(next))
  return 'moved'
}

/** 새 주소에서: 주소에 「넘어옴」 표시가 있으면 기억하고 주소에서 지운다 (이 탭에서만) */
export function noteMovedArrival(): void {
  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has(MOVED_PARAM)) return
    url.searchParams.delete(MOVED_PARAM)
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    sessionStorage.setItem(MOVED_KEY, '1')
  } catch { /* 저장소를 못 쓰면 안내만 안 뜬다 */ }
}

/** 옛 주소에서 넘어온 탭인가 */
export function arrivedFromOldAddress(): boolean {
  try { return sessionStorage.getItem(MOVED_KEY) === '1' } catch { return false }
}
