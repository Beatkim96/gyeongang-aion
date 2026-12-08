import { describe, expect, it } from 'vitest'
import { canDeleteEntry } from './leftover'

describe('canDeleteEntry — 지우기 버튼 (2026-11-29 M2)', () => {
  it('내 것은 언제나', () => {
    expect(canDeleteEntry('me', 'me', ['boss', 'me'])).toBe(true)
  })
  it('빠진 사람 것은 관리자만', () => {
    expect(canDeleteEntry('left', 'boss', ['boss', 'me'])).toBe(true)
    expect(canDeleteEntry('left', 'me', ['boss', 'me'])).toBe(false) // 관리자가 아닌 가족
  })
  it('아직 가족인 사람 것은 관리자도 못 지운다', () => {
    expect(canDeleteEntry('me', 'boss', ['boss', 'me'])).toBe(false)
  })
  it('로그인 전·멤버 0명', () => {
    expect(canDeleteEntry('x', undefined, ['x'])).toBe(false)
    expect(canDeleteEntry('x', 'boss', [])).toBe(false)
  })
})
