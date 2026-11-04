// 카톡 안 브라우저면 폰 기본 브라우저로 넘긴다. 방침·이용 안내·도움말은 로그인이 필요 없어 그대로 보여준다.
import { useEffect, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { isKakaoInApp, openInExternalBrowser } from '../lib/inApp'

const OPEN_IN_KAKAO = ['/privacy', '/terms', '/help']

export default function KakaoGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const blocked = isKakaoInApp() && !OPEN_IN_KAKAO.some(p => pathname.startsWith(p))
  useEffect(() => { if (blocked) openInExternalBrowser() }, [blocked])
  if (!blocked) return <>{children}</>
  return (
    <div className="gate">
      <div className="card gate-card">
        <p className="brand">견강하게</p>
        <h1>카카오톡 안에서는 로그인이 안 돼요</h1>
        <p className="muted">구글이 앱 안 브라우저 로그인을 막아서, 폰 기본 브라우저로 열어야 해요.</p>
        <button type="button" className="btn btn-primary" onClick={openInExternalBrowser}>크롬·사파리로 열기</button>
        <p className="muted small">안 열리면 오른쪽 위 ⋯ → 「다른 브라우저로 열기」</p>
      </div>
    </div>
  )
}
