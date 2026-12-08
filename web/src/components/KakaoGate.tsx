// 카톡 안 브라우저면 폰 기본 브라우저로 넘긴다. 로그인이 필요 없는 공개 화면은 그대로 보여준다.
// 2026-11-29 점검 B3-2: 예전엔 랜딩(/) · 증상 정보 · 건강 정보까지 막혀, 카톡으로 공유한 링크의 첫 화면이 전부 벽이었다.
// 이제 벽은 로그인이 필요한 곳(로그인 화면 · 로그인 뒤 화면)에서만 — 랜딩의 「로그인」 단추를 누르면 /login 으로 가서 그때 뜬다
import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { isKakaoInApp, openInExternalBrowser } from '../lib/inApp'
import Wordmark from './Wordmark'

const OPEN_IN_KAKAO = ['/privacy', '/terms', '/help', '/symptoms', '/health']
/** 카톡 안에서도 그대로 보여 줄 화면인가 — 랜딩은 「/」 하나만 (다른 주소의 앞부분이 아니라) */
export function openInKakao(pathname: string): boolean {
  return pathname === '/' || OPEN_IN_KAKAO.some(p => pathname === p || pathname.startsWith(`${p}/`))
}

export default function KakaoGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const blocked = isKakaoInApp() && !openInKakao(pathname)
  useEffect(() => { if (blocked) openInExternalBrowser() }, [blocked])
  if (!blocked) return <>{children}</>
  return (
    <div className="gate">
      <div className="card gate-card">
        <p className="brand"><Wordmark /></p>
        <h1>카카오톡 안에서는 로그인이 안 돼요</h1>
        <p className="muted">구글이 앱 안 브라우저 로그인을 막아서, 폰 기본 브라우저로 열어야 해요.</p>
        <button type="button" className="btn btn-primary" onClick={openInExternalBrowser}>크롬·사파리로 열기</button>
        <p className="muted small">안 열리면 오른쪽 위 ⋯ → 「다른 브라우저로 열기」</p>
      </div>
    </div>
  )
}
