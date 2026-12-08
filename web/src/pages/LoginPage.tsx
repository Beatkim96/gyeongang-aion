// 로그인 — Google 하나만. 회원가입도 같은 Google 로그인이다.
import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { isOtherInApp } from '../lib/inApp'
import { arrivedFromOldAddress } from '../lib/siteOrigin'
import { GoogleG } from '../components/GoogleG'
import { ErrorText } from '../components/ui'
import ThemeToggle from '../components/ThemeToggle'
import dogHello from '../assets/3d/dog_hello.webp'
import bowl from '../assets/3d/bowl.webp'
import Wordmark from '../components/Wordmark'

export default function LoginPage() {
  const { user, loading, signIn } = useAuth()
  const location = useLocation()
  const [error, setError] = useState('')
  // 만 14세 이상 확인 (2026-11-29 진기 · 개인정보위 아동·청소년 가이드라인이 예로 든 방법). 체크한 기록은 서버에도 기기에도 남기지 않는다 — 로그인할 때마다 확인
  const [over14, setOver14] = useState(false)
  const from = (location.state as { from?: string } | null)?.from ?? '/today'
  if (loading) return null
  if (user) return <Navigate to={from} replace />
  async function handleClick() {
    setError('')
    try { await signIn() } catch (e) { setError(friendlyError(e)) }
  }
  return (
    <div className="login">
      <div className="login-art" aria-hidden="true"><img src={dogHello} alt="" width="440" height="440" /><img className="login-bowl" src={bowl} alt="" width="400" height="325" /></div>
      <div className="login-panel">
        <div className="nav-foot-row"><Link className="brand" to="/"><Wordmark size="lg" /></Link><ThemeToggle /></div>
        <h1>우리 개 밥그릇,<br />숫자로 확인해요</h1>
        <p className="muted">봉투 한 장이면, 오늘 몇 kcal.<br />계정 하나로 바로 시작할 수 있어요.</p>
        {/* 12/4 옛 주소(web.app)에서 넘어온 탭에만 — 주소가 달라 로그인 · 알림이 따로다 */}
        {arrivedFromOldAddress() && <p className="small" role="status"><b>주소가 gyeongang.com 으로 바뀌었어요.</b> 기록은 그대로예요. 여기서 한 번만 다시 로그인해 주세요. 가족 알림을 쓰셨다면 「내 정보」에서 다시 켜고, 홈 화면에 추가한 바로가기는 새로 만들어 주세요.</p>}
        {/* Google 로그인 버튼은 구글 브랜딩 규정 모양 그대로 (흰 바탕 · 회색 테두리 · 색 G 로고) */}
        <label className="check login-age"><input type="checkbox" checked={over14} onChange={e => setOver14(e.target.checked)} />만 14세 이상이에요</label>
        <button type="button" className="btn btn-secondary btn-block" disabled={!over14} aria-describedby="age-note" onClick={handleClick}><GoogleG />Google 계정으로 계속하기</button>
        <ErrorText message={error} />
        {isOtherInApp() && <p className="warn warn-caution small">앱 안에서 열면 로그인이 막힐 수 있어요. 안 되면 크롬·사파리로 열어 주세요.</p>}
        <ul className="assure small"><li>실명인증 · 휴대폰 인증 없음</li><li>성분표 사진은 저장하지 않음</li><li>판정 없이 숫자만 비교</li></ul>
        <p className="muted small">계속하면 <Link to="/terms" style={{ textDecoration: 'underline' }}>이용 안내</Link>와 <Link to="/privacy" style={{ textDecoration: 'underline' }}>개인정보처리방침</Link>에 <span className="nowrap">동의하는 것으로 봐요.</span> <span id="age-note">만 14세 미만은 이용할 수 없어요. 위 칸을 체크하면 계속할 수 있어요.</span></p>
      </div>
    </div>
  )
}
