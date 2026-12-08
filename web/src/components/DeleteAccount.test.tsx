import { describe, expect, it, vi } from 'vitest'

vi.mock('../firebase', () => ({ callable: () => async () => ({ data: { ok: true } }), db: {}, app: {} }))
const { confirmOk } = await import('./DeleteAccount')

describe('탈퇴 확인 칸 (서버 confirmMatches 와 같은 규칙)', () => {
  it('이메일(대소문자 무시) 또는 이름', () => {
    expect(confirmOk(' ME@example.com ', 'me@example.com', '보호자')).toBe(true)
    expect(confirmOk('보호자', 'me@example.com', '보호자')).toBe(true)
    expect(confirmOk('보호', 'me@example.com', '보호자')).toBe(false)
    expect(confirmOk('', 'me@example.com', '보호자')).toBe(false)
    expect(confirmOk('x', null, null)).toBe(false)
  })
})
