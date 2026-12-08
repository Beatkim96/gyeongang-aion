// 끊긴 채 열어도 앱이 뜨게 (2026-11-29) — 화면이 다 뜬 뒤 서비스 워커를 등록하고 「이번 빌드를 받아 둬」라고 부른다.
// 저장·고르기는 전부 public/firebase-messaging-sw.js 가 한다 (알림용과 같은 파일 — 범위 '/' 에는 하나만 둘 수 있다).
// 끄는 방법: docs/ops/2026-11-29_오프라인_서비스워커.md
import { isKakaoInApp, isOtherInApp } from './inApp'

/** 서비스 워커는 이 파일 하나 — push.ts 도 같은 주소로 등록한다 */
export const SW_URL = '/firebase-messaging-sw.js'
/** 첫 화면이 쓰는 파일·Firestore 연결과 겹치지 않게 load 뒤 이만큼 더 기다린다 */
const AFTER_LOAD_MS = 3000
const RELOADED = 'gyeongang-reloaded-for-late-page'

/** 순수 함수 — 늦게 온 새 페이지로 새로고침해도 되나: 아직 아무것도 안 눌렀고, 같은 페이지로는 처음일 때만 */
export function shouldReload({ touched, html, reloadedFor }: { touched: boolean; html: string; reloadedFor: string | null }): boolean {
  return !touched && html !== reloadedFor
}

/** 서비스 워커가 5초를 기다리다 저장본을 연 뒤 새 빌드의 페이지가 도착했을 때 — 손대기 전이면 새로고침, 쓰는 중이면 다음에 열 때 */
function reloadWhenNewerPageArrives() {
  let touched = false
  const touch = () => { touched = true }
  window.addEventListener('pointerdown', touch, { capture: true, once: true })
  window.addEventListener('keydown', touch, { capture: true, once: true })
  navigator.serviceWorker.addEventListener('message', event => {
    const data = event.data as { type?: string; html?: string } | null
    if (data?.type !== 'gg-newer-page' || !data.html) return
    try {
      if (!shouldReload({ touched, html: data.html, reloadedFor: sessionStorage.getItem(RELOADED) })) return
      sessionStorage.setItem(RELOADED, data.html)
    } catch { return } // 저장소를 못 쓰면 반복 여부를 모르니 새로고침하지 않는다
    window.location.reload()
  })
}

async function register() {
  // 데이터 절약을 켠 사람에게는 미리 받지 않는다 (등록은 그대로 — 이미 저장한 것은 계속 쓴다)
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
  const sync = async () => { if (!saveData) (await navigator.serviceWorker.ready).active?.postMessage({ type: 'gg-sync' }) }
  try {
    // 옛 워커(푸시만)는 이 메시지를 모른다 → 새 워커로 바뀌면 한 번 더 부른다 (겹쳐도 받기는 한 번만 — 워커의 locked)
    navigator.serviceWorker.addEventListener('controllerchange', () => void sync())
    await navigator.serviceWorker.register(SW_URL)
    await sync()
  } catch (e) { console.warn('서비스 워커 등록 실패 — 온라인에서는 그대로 쓸 수 있다', e) }
}

export function startOfflineApp() {
  // 개발 서버·e2e(Vite dev)에서는 켜지지 않는다. 앱 안 브라우저(카톡 등)는 잠깐 보고 닫는 곳이라 미리 받지 않는다
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || isKakaoInApp() || isOtherInApp()) return
  reloadWhenNewerPageArrives()
  const later = () => { setTimeout(() => void register(), AFTER_LOAD_MS) }
  if (document.readyState === 'complete') later()
  else window.addEventListener('load', later, { once: true })
}
