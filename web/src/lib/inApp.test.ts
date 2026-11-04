import { describe, expect, it } from 'vitest'
import { externalOpenUrl, isKakaoInApp, isOtherInApp } from './inApp'

const KAKAO = 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36;KAKAOTALK 2410680'
const INSTA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 340.0.0'
const NAVER = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.9.5)'
const CHROME = 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36'

describe('앱 안 브라우저 판별', () => {
  it('카톡만 카톡으로 본다', () => {
    expect(isKakaoInApp(KAKAO)).toBe(true)
    expect(isKakaoInApp(INSTA)).toBe(false)
    expect(isKakaoInApp(CHROME)).toBe(false)
  })
  it('인스타·네이버는 「다른 앱 안」으로 본다 — 자동으로 못 넘기니 안내만', () => {
    expect(isOtherInApp(INSTA)).toBe(true)
    expect(isOtherInApp(NAVER)).toBe(true)
    expect(isOtherInApp(KAKAO)).toBe(false)
    expect(isOtherInApp(CHROME)).toBe(false)
  })
  it('기본 브라우저로 여는 주소는 원래 주소를 통째로 담는다', () => {
    expect(externalOpenUrl('https://gyeongang-164e8.web.app/today?dog=a b')).toBe('kakaotalk://web/openExternal?url=https%3A%2F%2Fgyeongang-164e8.web.app%2Ftoday%3Fdog%3Da%20b')
  })
})
