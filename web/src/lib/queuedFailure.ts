// 끊긴 동안 남긴 기록이 연결된 뒤 서버에서 거절됐을 때 알려 주는 표시 (2026-11-29 합친 결과 검토 #6).
// 예: 폰 시계가 10분 넘게 빠름 · 7일 넘게 지나 연결됨 → 규칙이 거절. 전엔 콘솔에만 남고 기록이 말없이 사라졌다.
// ⚠️ 화면을 새로 연 뒤에 거절된 것은 알 수 없다 (Firestore 가 예전 쓰기의 결과를 새 화면에 알려 주지 않는다)
import { useSyncExternalStore } from 'react'

let failed = false
const listeners = new Set<() => void>()
function set(next: boolean) { failed = next; listeners.forEach(l => l()) }

export const reportQueuedFailure = () => set(true)
export const dismissQueuedFailure = () => set(false)
export const hasQueuedFailure = () => failed

export function useQueuedFailure(): boolean {
  return useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, hasQueuedFailure)
}
