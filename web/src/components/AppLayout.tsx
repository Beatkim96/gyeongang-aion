// 로그인 뒤 모든 화면의 틀. 폰은 아래 탭, PC 는 왼쪽 사이드바. 메뉴 항목은 이 파일 한 곳에만 있다.
// 통계·커뮤니티는 아직 없는 화면이라 넣지 않는다 (없는 걸 테스터에게 보여주지 않는다).
// 「불편한 점 알려주기」·「로그아웃」은 본문 아래가 아니라 틀에 둔다 (2026-10-13) —
// 화면마다 큰 버튼 두 개가 깔려서 본 내용보다 눈에 띄었다. PC 는 옆 메뉴 맨 아래, 폰은 위 띠 오른쪽.
import { useState, type ReactNode } from 'react'
import { Link, NavLink, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import FeedbackPanel from './FeedbackButton'
import ThemeToggle from './ThemeToggle'

const ICON: Record<string, ReactNode> = {
  today: <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  add: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm1 5v3h3v2h-3v3h-2v-3H8v-2h3V8z" />,
  scan: <path d="M4 8V5a1 1 0 0 1 1-1h3v2H6v2zm12-4h3a1 1 0 0 1 1 1v3h-2V6h-2zM6 16v2h2v2H5a1 1 0 0 1-1-1v-3zm14 0v3a1 1 0 0 1-1 1h-3v-2h2v-2zM7 11h10v2H7z" />,
  foods: <path d="M4 4h16v16H4zm3 3v2h10V7zm0 4v2h10v-2zm0 4v2h6v-2z" />,
  dogs: <path d="M7 4 4 8v4a8 8 0 0 0 16 0V8l-3-4-2 3H9zm2 7a1.2 1.2 0 1 1 0 2.4A1.2 1.2 0 0 1 9 11zm6 0a1.2 1.2 0 1 1 0 2.4A1.2 1.2 0 0 1 15 11zm-3 3 2 1.5-2 1.5-2-1.5z" />,
  help: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1 13h2v2h-2zm1-10a3.5 3.5 0 0 1 3.5 3.5c0 1.6-1 2.3-1.8 2.9-.6.4-.7.7-.7 1.6h-2c0-1.7.5-2.4 1.4-3 .7-.5 1.1-.8 1.1-1.5a1.5 1.5 0 0 0-3 0h-2A3.5 3.5 0 0 1 12 6z" />,
}

export default function AppLayout({ title, children }: { title: string; children: ReactNode }) {
  const { user, signOut } = useAuth()
  const [params] = useSearchParams()
  const [feedback, setFeedback] = useState(false)
  const dog = params.get('dog')
  // 강아지가 2마리 이상일 때 고른 강아지를 메뉴 이동 내내 들고 다닌다 — 빠지면 다른 강아지에 기록이 들어갔다 (2026-10-18 점검)
  const withDog = (path: string) => (dog ? `${path}?${new URLSearchParams({ dog })}` : path)
  const items = [
    { to: withDog('/today'), key: 'today', label: '오늘' },
    { to: withDog('/records/new'), key: 'add', label: '기록' },
    { to: withDog('/foods/scan'), key: 'scan', label: '성분표' },
    { to: withDog('/foods/manage'), key: 'foods', label: '음식 관리' },
    { to: withDog('/dogs'), key: 'dogs', label: '우리 강아지' },
    { to: withDog('/help'), key: 'help', label: '도움말' },
  ]
  const name = user?.displayName ?? '이름 없음'
  // 같은 버튼 두 벌 — 폰(위 띠)과 PC(옆 메뉴 아래) 중 화면 폭에 맞는 한 벌만 보인다
  const actions = <>
    <button type="button" className="quiet-btn" aria-expanded={feedback} onClick={() => setFeedback(true)}>불편한 점 알려주기</button>
    <button type="button" className="quiet-btn" onClick={() => void signOut()}>로그아웃</button>
  </>
  return (
    <div className="shell">
      <header className="shell-top"><Link className="brand" to={withDog('/today')}>견강하게</Link><div className="top-actions"><ThemeToggle />{actions}</div></header>
      <nav className="nav" aria-label="메뉴">
        <div className="nav-extra"><Link className="brand" to={withDog('/today')}>견강하게</Link></div>
        {items.map(i => (
          <NavLink key={i.key} to={i.to} end>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{ICON[i.key]}</svg>{i.label}
          </NavLink>
        ))}
        <div className="nav-foot">
          <div className="nav-foot-row"><p className="account"><span className="avatar" aria-hidden="true">{name.slice(0, 1)}</span><span className="break">{name}</span></p><ThemeToggle /></div>
          {actions}
        </div>
      </nav>
      <main className="shell-main">
        <h1 className="break">{title}</h1>
        {feedback && <FeedbackPanel onClose={() => setFeedback(false)} />}
        {children}
      </main>
    </div>
  )
}
