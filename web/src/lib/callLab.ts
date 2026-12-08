// AI 전화 실험실 (A5-2) 화면 쪽 — 서버 함수 부르기 · 지난 대화 읽기/지우기. 서버는 functions/src/callLab.ts
// 🔴 쓸 수 있는 사람은 서버가 정한다(callLabConfig.ts). 화면은 callLabAccess 로 물어서 아니면 「없는 화면」을 보인다.
import { collection, deleteDoc, doc, getDocs, query, where } from 'firebase/firestore'
import type { BookingMemo } from '@shared'
import { callable, db } from '../firebase'

export type LabRole = 'agent' | 'staff'
export type LabTurn = { role: LabRole; text: string }
export type LabMode = 'manual' | 'sim'
export type SimPreset = 'kind' | 'busy' | 'full' | 'curious'
export type LabBooking = {
  status: 'none' | 'confirmed' | 'pending_owner' | 'declined'
  date: string | null; time: string | null
  bring: string[]; clinicRequests: string[]; ownerToConfirm: string[]
}
export type LabTurnResult = {
  sessionId: string
  turns: LabTurn[]
  line: LabTurn
  done?: boolean
  hangUp?: boolean
  booking?: LabBooking
  guarded?: string[]
  meta: { model: string; inputTokens: number; outputTokens: number; ms: number; costKrw: number }
  usedToday: number
  dailyLimit: number
}
export type LabSession = { id: string; mode: LabMode; preset: SimPreset | null; memo: BookingMemo; turns: LabTurn[]; booking?: LabBooking; updatedAt?: { toMillis(): number } }

/** 화면의 프리셋 이름 — 서버 SIM_PRESETS 와 같은 키 */
export const PRESET_LABELS: Record<SimPreset, string> = { kind: '친절', busy: '바쁨', full: '예약 꽉 참', curious: '질문 많음' }
export const BOOKING_STATUS_LABELS: Record<LabBooking['status'], string> = { none: '아직 없음', confirmed: '확정', pending_owner: '보호자 확인 필요', declined: '예약 안 됨' }

export const callLabAccess = callable<void, { allowed: boolean; dailyLimit: number }>('callLabAccess')
export const callLabTurn = callable<{
  sessionId: string | null; memo: BookingMemo; turns: LabTurn[]; mode: LabMode; preset: SimPreset; speaker: LabRole
}, LabTurnResult>('callLabTurn')

/** 내 지난 대화 — uid 조건 하나로만 읽는다(규칙이 본인 것만 허락). 정렬은 화면에서 (색인 안 만들려고) */
export async function listMySessions(uid: string): Promise<LabSession[]> {
  const snap = await getDocs(query(collection(db, 'callLab'), where('uid', '==', uid)))
  return snap.docs
    .map(d => ({ id: d.id, ...(d.data() as Omit<LabSession, 'id'>) }))
    .sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0))
    .slice(0, 20)
}

export function deleteSession(id: string) {
  return deleteDoc(doc(db, 'callLab', id))
}

/** 시뮬레이터 자동 대화를 멈출 때인가 — 상담원이 마무리했거나 직원이 끊었거나 마디가 다 찼으면 */
export function shouldStop(r: Pick<LabTurnResult, 'done' | 'hangUp' | 'turns'>, maxTurns = 40): boolean {
  return r.done === true || r.hangUp === true || r.turns.length >= maxTurns
}
