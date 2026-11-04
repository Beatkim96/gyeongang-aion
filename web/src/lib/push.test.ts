import { describe, expect, it, vi } from 'vitest'

vi.mock('../firebase', () => ({ app: {}, db: {} }))
const { pushState } = await import('./push')

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36'
const base = { standalone: false, hasApis: true, permission: 'default' as NotificationPermission, savedToken: false }

describe('pushState', () => {
  it('아이폰은 홈 화면에 추가(설치)해야 — 안 했으면 설치 안내가 먼저', () => {
    expect(pushState({ ...base, ua: IPHONE, hasApis: false })).toBe('needInstall')
    expect(pushState({ ...base, ua: IPHONE, standalone: true })).toBe('off')
  })
  it('갤럭시는 바로 켤 수 있다', () => {
    expect(pushState({ ...base, ua: ANDROID })).toBe('off')
    expect(pushState({ ...base, ua: ANDROID, permission: 'granted', savedToken: true })).toBe('on')
  })
  it('허락했어도 이 기기 토큰이 없으면 꺼진 상태', () => {
    expect(pushState({ ...base, ua: ANDROID, permission: 'granted', savedToken: false })).toBe('off')
  })
  it('차단했으면 설정 안내, 푸시가 없는 브라우저면 지원 안 함', () => {
    expect(pushState({ ...base, ua: ANDROID, permission: 'denied' })).toBe('denied')
    expect(pushState({ ...base, ua: ANDROID, hasApis: false })).toBe('unsupported')
  })
})
