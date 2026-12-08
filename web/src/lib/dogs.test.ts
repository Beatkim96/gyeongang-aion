// 2026-11-29 점검 B1 — 연결이 끊긴 채 열면 캐시의 「없음」을 「0마리」로 읽어 등록 화면으로 튕기던 것
import { describe, expect, it, vi } from 'vitest'

vi.mock('../firebase', () => ({ db: {} }))
const { shouldSendToRegister, snapshotState } = await import('./dogs')
const snap = (exists: boolean, fromCache: boolean) => ({ exists: () => exists, metadata: { fromCache } })

describe('snapshotState', () => {
  it('캐시에서 온 「없음」은 서버 답이 아니다 → wait', () => {
    expect(snapshotState(snap(false, true))).toBe('wait')
    expect(snapshotState(snap(false, false))).toBe('missing')
    expect(snapshotState(snap(true, true))).toBe('exists') // 캐시에 있으면 그대로 그린다
  })
})
describe('shouldSendToRegister', () => {
  const base = { dogs: [], loading: false, offline: false, error: '' }
  it('서버가 0마리라고 확인했을 때만', () => {
    expect(shouldSendToRegister(base)).toBe(true)
    expect(shouldSendToRegister({ ...base, offline: true })).toBe(false)
    expect(shouldSendToRegister({ ...base, loading: true })).toBe(false)
    expect(shouldSendToRegister({ ...base, error: '연결이 불안정해요' })).toBe(false)
    expect(shouldSendToRegister({ ...base, dogs: [{}] })).toBe(false)
  })
})
