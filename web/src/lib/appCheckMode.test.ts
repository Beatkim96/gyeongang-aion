import { describe, expect, it } from 'vitest'
import { appCheckMode } from './appCheckMode'

describe('appCheckMode — App Check 켜는 규칙', () => {
  it('사이트 키가 없거나 공백이면 꺼짐 (지금 배포본·e2e 그대로)', () => {
    expect(appCheckMode({})).toEqual({ on: false })
    expect(appCheckMode({ VITE_APPCHECK_SITE_KEY: '   ', VITE_USE_EMULATOR: '1' })).toEqual({ on: false })
  })
  it('키가 있으면 reCAPTCHA Enterprise 가 기본, 운영에선 디버그 토큰 없음', () => {
    expect(appCheckMode({ VITE_APPCHECK_SITE_KEY: 'k' })).toEqual({ on: true, siteKey: 'k', provider: 'enterprise', debugToken: null })
  })
  it('v3 를 고르면 v3', () => {
    expect(appCheckMode({ VITE_APPCHECK_SITE_KEY: 'k', VITE_APPCHECK_PROVIDER: 'V3' })).toMatchObject({ provider: 'v3' })
  })
  it('에뮬레이터면 디버그 토큰 — 등록한 값이 있으면 그 값, 없으면 true(새로 발급)', () => {
    expect(appCheckMode({ VITE_APPCHECK_SITE_KEY: 'k', VITE_USE_EMULATOR: '1', VITE_APPCHECK_DEBUG_TOKEN: 'abc' })).toMatchObject({ debugToken: 'abc' })
    expect(appCheckMode({ VITE_APPCHECK_SITE_KEY: 'k', VITE_USE_EMULATOR: '1' })).toMatchObject({ debugToken: true })
  })
  it('운영 빌드에 디버그 토큰 값이 섞여 들어가도 쓰지 않음', () => {
    expect(appCheckMode({ VITE_APPCHECK_SITE_KEY: 'k', VITE_APPCHECK_DEBUG_TOKEN: 'abc' })).toMatchObject({ debugToken: null })
  })
})
