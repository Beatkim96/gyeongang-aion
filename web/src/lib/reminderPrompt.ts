// 첫 기록 뒤 「알람 켤까요?」 (2026-11-25 진기 요청) — 보여 줄지 정하는 순수 함수 + 이 기기에 「괜찮아요」 기억하기.
// 강아지마다 따로 기억한다 (localStorage — 막힌 브라우저면 이 화면에서만). DailyTip 과 같은 방식
const KEY = 'reminderPromptDone'

type Store = Pick<Storage, 'getItem' | 'setItem'>
const local = (): Store | null => { try { return localStorage } catch { return null } }
let memDone: string[] = [] // 저장이 막힌 브라우저용

/** 이 기기에서 이미 닫았거나 설정하러 간 강아지 id 목록 */
export function readPromptDone(store: Store | null = local()): string[] {
  try {
    const raw = JSON.parse(store?.getItem(KEY) ?? '[]')
    return [...new Set([...(Array.isArray(raw) ? raw.filter(x => typeof x === 'string') : []), ...memDone])]
  } catch { return memDone }
}

/** 이 강아지는 다시 묻지 않는다 */
export function markPromptDone(dogId: string, store: Store | null = local()) {
  const next = [...new Set([...readPromptDone(store), dogId])].slice(-50) // 끝없이 쌓이지 않게
  memDone = next
  try { store?.setItem(KEY, JSON.stringify(next)) } catch { /* 이 화면에서만 */ }
}

/** 보여 줄까 — 방금 기록을 남겼고, 그 강아지의 첫 기록이고, 알림이 아직 없고, 이 기기에서 닫은 적 없을 때만.
 *  recordCount · hasReminder 가 undefined 면 아직 읽는 중 → 안 보인다 */
export function shouldShowPrompt(p: { justRecorded: boolean; dogId: string; recordCount: number | undefined; hasReminder: boolean | undefined; done: readonly string[] }): boolean {
  return p.justRecorded && p.dogId !== '' && p.recordCount === 1 && p.hasReminder === false && !p.done.includes(p.dogId)
}

/** 그 강아지의 알림 화면으로 가는 주소 — 시각 고르기를 펼친 채로 (2026-12-08 예전 /me?reminder=) */
export function reminderSetupPath(dogId: string): string {
  return `/dogs/${encodeURIComponent(dogId)}/alerts?open=1`
}
