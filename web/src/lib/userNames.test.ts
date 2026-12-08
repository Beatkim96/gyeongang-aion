// 2026-11-29 점검 B11 — 한 번 실패한 이름 조회가 캐시에 남지 않는다
import { describe, expect, it, vi } from 'vitest'

const getDoc = vi.fn()
vi.mock('../firebase', () => ({ db: {} }))
vi.mock('firebase/firestore', () => ({ doc: () => ({}), getDoc: (...a: unknown[]) => getDoc(...a) }))
const { createUserNameLookup } = await import('./userNames')

describe('createUserNameLookup', () => {
  it('탈퇴한 사람 표식은 읽지 않고 「탈퇴한 가족」', async () => {
    expect(await createUserNameLookup()('deleted-user')).toBe('탈퇴한 가족')
    expect(getDoc).not.toHaveBeenCalled()
  })

  it('실패하면 이번엔 「가족」, 다음엔 다시 읽는다', async () => {
    getDoc.mockRejectedValueOnce({ code: 'unavailable' }).mockResolvedValueOnce({ data: () => ({ displayName: '동생' }) })
    const lookup = createUserNameLookup()
    expect(await lookup('u1')).toBe('가족')
    expect(await lookup('u1')).toBe('동생')
    expect(await lookup('u1')).toBe('동생')
    expect(getDoc).toHaveBeenCalledTimes(2) // 성공한 값은 캐시
  })
})
