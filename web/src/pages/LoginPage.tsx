// 로그인 — Google 하나만. 회원가입도 같은 Google 로그인이다.
import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { isOtherInApp } from '../lib/inApp'
import { GoogleG } from '../components/GoogleG'
import { ErrorText } from '../components/ui'
import ThemeToggle from '../components/ThemeToggle'
import dogWave from '../assets/3d/dog_wave.webp'
import bowl from '../assets/3d/bowl.webp'

export default function LoginPage() {
  const { user, loading, signIn } = useAuth()
  const location = useLocation()
  const [error, setError] = useState('')
  const from = (location.state as { from?: string } | null)?.from ?? '/today'
  if (loading) return null
  if (user) return <Navigate to={from} replace />
  async function handleClick() {
    setError('')
    try { await signIn() } catch (e) { setError(friendlyError(e)) }
  }
  return (
    <div className="login">
      <div className="login-art" aria-hidden="true"><img src={dogWave} alt="" width="344" height="440" /><img className="login-bowl" src={bowl} alt="" width="400" height="325" /></div>
      <div className="login-panel">
        <div className="nav-foot-row"><Link className="brand" to="/">견강하게</Link><ThemeToggle /></div>
        <h1>우리 개 밥그릇,<br />숫자로 확인해요</h1>
        <p className="muted">계정 하나로 바로 시작할 수 있어요.</p>
        {/* Google 로그인 버튼은 구글 브랜딩 규정 모양 그대로 (흰 바탕 · 회색 테두리 · 색 G 로고) */}
        <button type="button" className="btn btn-secondary btn-block" onClick={handleClick}><GoogleG />Google 계정으로 계속하기</button>
        <ErrorText message={error} />
        {isOtherInApp() && <p className="warn warn-caution small">앱 안에서 열면 로그인이 막힐 수 있어요. 안 되면 크롬·사파리로 열어 주세요.</p>}
        <ul className="assure small"><li>실명인증 · 휴대폰 인증 없음</li><li>성분표 사진은 저장하지 않음</li><li>판정 없이 숫자만 비교</li></ul>
        <p className="muted small">계속하면 <Link to="/terms" style={{ textDecoration: 'underline' }}>이용 안내</Link>와 <Link to="/privacy" style={{ textDecoration: 'underline' }}>개인정보처리방침</Link>에 동의하는 것으로 봐요.</p>
      </div>
    </div>
  )
}
