// 옛 주소(web.app)를 떠나기 전에 하는 일 (2026-12-04) — siteOrigin.ts 의 moveIfOldAddress 가 쓴다.
// 옛 주소에서만 불러온다(동적 import) — 평소 첫 화면 무게를 늘리지 않는다.
import { rememberSignedIn } from './signedInHint'
import { PENDING_WAIT_MS } from './siteOrigin'

/** 안 올라간 기록이 다 올라갔나 — 로그인 복원 · 전송을 넉넉히 기다린다 */
export async function pendingDone(): Promise<boolean> {
  const { pendingWritesDone } = await import('../firebase')
  return pendingWritesDone(PENDING_WAIT_MS)
}

/** 옛 주소에 남은 것 정리 — 하나가 실패해도 나머지는 한다 */
export async function cleanupOldAddress(signedIn: boolean): Promise<void> {
  const quiet = async (work: () => Promise<unknown>) => { try { await work() } catch (e) { console.warn('옛 주소 정리 중 하나 실패', e) } }
  if ('serviceWorker' in navigator) {
    const regs = await navigator.serviceWorker.getRegistrations().catch(() => [])
    for (const reg of regs) {
      // 푸시 구독을 끊는다 — 안 끊으면 새 주소에서 알림을 켠 뒤 같은 폰에 두 번 온다
      await quiet(async () => { await (await reg.pushManager?.getSubscription())?.unsubscribe() })
      await quiet(() => reg.unregister())
    }
  }
  if ('caches' in window) await quiet(async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(n => n.startsWith('gg-app-')).map(n => caches.delete(n)))
  })
  if (signedIn) {
    // 기록은 이미 다 올라갔다(pendingDone) → 캐시를 지우고 이 주소의 로그인도 끝낸다
    await quiet(async () => {
      const { clearLocalCache, auth } = await import('../firebase')
      await clearLocalCache()
      const { signOut } = await import('firebase/auth')
      await signOut(auth)
    })
  }
  await quiet(async () => {
    rememberSignedIn(false)
    for (const key of Object.keys(localStorage)) if (key.startsWith('gyeongang-push-token-')) localStorage.removeItem(key)
  })
}
