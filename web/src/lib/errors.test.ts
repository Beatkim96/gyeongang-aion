import { describe, expect, it } from 'vitest'
import { friendlyError } from './errors'

describe('friendlyError — 영어 원문을 화면에 내보내지 않는다', () => {
  it('알림 등록 실패(브라우저 영어, code 없음) → 한국어 안내', () => {
    const m = friendlyError(new Error('Registration failed - permission denied'))
    expect(m).toMatch(/알림 등록이 안 됐어요/)
    expect(m).not.toMatch(/[A-Za-z]{4,}/)
  })
  it('DOMException(AbortError, 숫자 code) → 한국어 안내', () => {
    const e = Object.assign(new Error('Registration failed - push service error'), { name: 'AbortError', code: 20 })
    expect(friendlyError(e)).toMatch(/알림 등록이 안 됐어요/)
  })
  it('messaging 코드 → 한국어', () => {
    expect(friendlyError(Object.assign(new Error('x'), { code: 'messaging/permission-blocked' }))).toMatch(/차단/)
    expect(friendlyError(Object.assign(new Error('x'), { code: 'messaging/token-subscribe-failed' }))).toMatch(/알림 등록/)
  })
  it('모르는 영어 문구(code 없음) → 일반 안내', () => {
    expect(friendlyError(new Error('Something weird happened'))).toBe('문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.')
  })
  it('한국어 문구는 그대로', () => {
    expect(friendlyError(new Error('하루 20장까지예요'))).toBe('하루 20장까지예요')
  })
})

// 2026-11-29 점검 B18 — 영문 오류 코드를 화면 문구에 붙이지 않는다
describe('알 수 없는 코드', () => {
  it('functions/internal 은 「서버에서 문제가 생겼어요」, 코드 꼬리표 없음', () => {
    const msg = friendlyError({ code: 'functions/internal', message: 'INTERNAL' })
    expect(msg).toBe('서버에서 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.')
    expect(friendlyError({ code: 'functions/aborted', message: 'x' })).not.toMatch(/[a-z]+\//)
  })
})
