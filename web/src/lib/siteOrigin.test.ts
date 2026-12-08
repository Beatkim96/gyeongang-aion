// 2026-12-04 공식 주소로 넘기기 — 옛 주소만, 같은 경로 그대로, 넘기기 전에 기록 · 구독 정리
import { afterEach, describe, expect, it, vi } from 'vitest'
import { canonicalUrl, CLEANUP_WAIT_MS, moveIfOldAddress, SITE_ORIGIN, withMovedMark, type MoveDeps } from './siteOrigin'

const OLD = 'https://gyeongang-164e8.web.app'
function deps(over: Partial<MoveDeps> = {}) {
  const calls: string[] = []
  const d: MoveDeps = {
    href: `${OLD}/today?dog=a1`, online: true, wasSignedIn: true,
    pendingDone: async () => { calls.push('pending'); return true },
    cleanup: async () => { calls.push('cleanup') },
    replace: url => { calls.push(`replace ${url}`) },
    ...over,
  }
  return { d, calls }
}
afterEach(() => { vi.useRealTimers() })

describe('canonicalUrl', () => {
  it('옛 주소는 같은 경로 · 쿼리 · # 를 붙여 공식 주소로', () => {
    expect(canonicalUrl(`${OLD}/today?dog=a1#x`)).toBe(`${SITE_ORIGIN}/today?dog=a1#x`)
    expect(canonicalUrl(`${OLD}/`)).toBe(`${SITE_ORIGIN}/`)
  })
  it('Firebase 예약 경로(/__/)는 넘기지 않는다', () => {
    expect(canonicalUrl(`${OLD}/__/auth/handler?x=1`)).toBeNull()
  })
  it('공식 주소 · 로그인 창 주소(firebaseapp.com) · 개발 주소 · 미리보기 채널은 그대로', () => {
    expect(canonicalUrl('https://gyeongang.com/today')).toBeNull()
    expect(canonicalUrl('https://gyeongang-164e8.firebaseapp.com/today')).toBeNull()
    expect(canonicalUrl('http://localhost:5173/today')).toBeNull()
    expect(canonicalUrl('http://127.0.0.1:4173/')).toBeNull()
    expect(canonicalUrl('https://gyeongang-164e8--pr-1-abc.web.app/')).toBeNull()
  })
  it('이상한 주소는 넘기지 않는다', () => {
    expect(canonicalUrl('not a url')).toBeNull()
    expect(canonicalUrl('https://evil.example/gyeongang-164e8.web.app')).toBeNull()
  })
})

describe('withMovedMark', () => {
  it('쿼리와 # 를 지키면서 표시를 붙인다', () => {
    expect(withMovedMark(`${SITE_ORIGIN}/today?dog=a1#x`)).toBe(`${SITE_ORIGIN}/today?dog=a1&moved=1#x`)
    expect(withMovedMark(`${SITE_ORIGIN}/`)).toBe(`${SITE_ORIGIN}/?moved=1`)
  })
})

describe('moveIfOldAddress', () => {
  it('옛 주소 · 온라인 · 기록이 다 올라감 → 기다림 → 정리 → 넘김 순서', async () => {
    const { d, calls } = deps()
    expect(await moveIfOldAddress(d)).toBe('moved')
    expect(calls).toEqual(['pending', 'cleanup', `replace ${SITE_ORIGIN}/today?dog=a1&moved=1`])
  })
  it('안 올라간 기록이 남았으면 넘기지 않고, 정리도 하지 않는다 (기록을 버리지 않는다)', async () => {
    const { d, calls } = deps({ pendingDone: async () => false })
    expect(await moveIfOldAddress(d)).toBe('stay')
    expect(calls).toEqual([])
  })
  it('기록 확인이 실패해도 넘기지 않는다', async () => {
    const { d, calls } = deps({ pendingDone: async () => { throw new Error('x') } })
    expect(await moveIfOldAddress(d)).toBe('stay')
    expect(calls).toEqual([])
  })
  it('인터넷이 끊겼으면 아무것도 하지 않는다 (옛 저장본으로 그대로 쓴다)', async () => {
    const { d, calls } = deps({ online: false })
    expect(await moveIfOldAddress(d)).toBe('stay')
    expect(calls).toEqual([])
  })
  it('로그인한 적이 없으면 기록 확인 없이 정리하고 넘긴다 (Firebase 를 불러오지 않는다)', async () => {
    const { d, calls } = deps({ wasSignedIn: false, href: `${OLD}/` })
    expect(await moveIfOldAddress(d)).toBe('moved')
    expect(calls).toEqual(['cleanup', `replace ${SITE_ORIGIN}/?moved=1`])
  })
  it('정리가 실패하거나 끝나지 않아도 넘긴다', async () => {
    const failed = deps({ cleanup: async () => { throw new Error('x') } })
    expect(await moveIfOldAddress(failed.d)).toBe('moved')
    vi.useFakeTimers()
    const stuck = deps({ cleanup: () => new Promise(() => {}) })
    const p = moveIfOldAddress(stuck.d)
    await vi.advanceTimersByTimeAsync(CLEANUP_WAIT_MS)
    expect(await p).toBe('moved')
    expect(stuck.calls.at(-1)).toMatch(/^replace /)
  })
  it('공식 주소 · 개발 주소에서는 아무것도 하지 않는다', async () => {
    for (const href of ['https://gyeongang.com/today', 'http://localhost:5173/']) {
      const { d, calls } = deps({ href })
      expect(await moveIfOldAddress(d)).toBe('stay')
      expect(calls).toEqual([])
    }
  })
})
