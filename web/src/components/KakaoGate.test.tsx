// 2026-11-29 점검 B3-2 — 카톡 안 브라우저에서 공개 화면은 통과, 로그인이 필요한 곳만 벽
import { describe, expect, it } from 'vitest'
import { openInKakao } from './KakaoGate'

describe('openInKakao', () => {
  it('랜딩 · 증상 정보 · 건강 정보 · 방침 · 약관 · 도움말은 통과', () => {
    for (const p of ['/', '/symptoms', '/health', '/privacy', '/terms', '/help']) expect(openInKakao(p)).toBe(true)
  })
  it('로그인 화면 · 로그인 뒤 화면은 벽', () => {
    for (const p of ['/login', '/today', '/me', '/records/new', '/dogs/new', '/healthy', '/helpx']) expect(openInKakao(p)).toBe(false)
  })
})
