import { describe, expect, it } from 'vitest'
import { installMode } from './pwa'

const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36'
const SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const KAKAO = `${ANDROID_CHROME} KAKAOTALK 10.8.0`
const INSTA = `${IPHONE} Instagram 300.0`

describe('installMode', () => {
  it('갤럭시 크롬·삼성 인터넷은 브라우저가 설치 이벤트를 줄 때만 버튼', () => {
    expect(installMode({ ua: ANDROID_CHROME, standalone: false, canPrompt: true })).toBe('button')
    expect(installMode({ ua: SAMSUNG, standalone: false, canPrompt: true })).toBe('button')
    expect(installMode({ ua: ANDROID_CHROME, standalone: false, canPrompt: false })).toBe('hidden')
  })
  it('아이폰은 버튼 대신 공유 → 홈 화면에 추가 안내', () => {
    expect(installMode({ ua: IPHONE, standalone: false, canPrompt: false })).toBe('ios')
  })
  it('이미 설치해서 열었으면 안 보인다', () => {
    expect(installMode({ ua: IPHONE, standalone: true, canPrompt: false })).toBe('hidden')
    expect(installMode({ ua: ANDROID_CHROME, standalone: true, canPrompt: true })).toBe('hidden')
  })
  it('카톡·인스타 앱 안 브라우저면 안 보인다 (인앱 안내가 먼저)', () => {
    expect(installMode({ ua: KAKAO, standalone: false, canPrompt: true })).toBe('hidden')
    expect(installMode({ ua: INSTA, standalone: false, canPrompt: false })).toBe('hidden')
  })
})
