import { describe, expect, it } from 'vitest'
import { labelErrorMessage } from './labelError'

const err = (code: string, message = '', reason?: string) => ({ code: `functions/${code}`, message, ...(reason ? { details: { reason } } : {}) })

describe('labelErrorMessage — 원인별 문구 (2026-11-26 점검 B4)', () => {
  it('하루 상한은 서버 문구 그대로', () => {
    expect(labelErrorMessage(err('resource-exhausted', '성분표는 하루 20장까지 읽을 수 있어요.', 'limit'))).toBe('성분표는 하루 20장까지 읽을 수 있어요.')
  })
  it('서버 과부하는 다시 찍으라고 하지 않는다', () => {
    const m = labelErrorMessage(err('unavailable', 'AI 서버가 잠시 바빠요. 잠시 뒤 같은 사진으로 다시 해 주세요.', 'busy'))
    expect(m).toContain('바빠요')
    expect(m).not.toContain('찍어')
  })
  it('설정 문제(internal + 한국어)는 서버 문구', () => {
    expect(labelErrorMessage(err('internal', '서버 설정 문제예요. 사진 문제는 아니니 관리자에게 알려 주세요.', 'server'))).toContain('설정')
  })
  it('사진 문제는 다시 찍기 안내', () => {
    expect(labelErrorMessage(err('invalid-argument', '표를 끝까지 읽지 못했어요. 다시 찍어 주세요.', 'photo'))).toContain('다시 찍어')
    expect(labelErrorMessage(err('internal', 'internal', 'photo'))).toContain('반사광')
  })
  it('시간 초과 · 인터넷 끊김 · 원인 없는 internal 은 사진 탓이 아니다', () => {
    expect(labelErrorMessage(err('deadline-exceeded', 'deadline-exceeded'))).toContain('오래')
    expect(labelErrorMessage(err('internal', 'internal'), false)).toContain('인터넷')
    const unknown = labelErrorMessage(err('internal', 'internal'))
    expect(unknown).toContain('서버')
    expect(unknown).not.toContain('찍어')
  })
  it('로그인 풀림', () => {
    expect(labelErrorMessage(err('unauthenticated', 'x'))).toContain('로그인')
  })
  it('이상한 값이 와도 문구는 나온다', () => {
    expect(labelErrorMessage(undefined)).toMatch(/[가-힣]/)
    expect(labelErrorMessage('boom')).toMatch(/[가-힣]/)
  })
})
