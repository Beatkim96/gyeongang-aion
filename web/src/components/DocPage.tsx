// 방침·이용 안내·도움말의 틀. 로그인 없이 열리고 카톡 안에서도 그대로 보인다.
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import ThemeToggle from './ThemeToggle'

export default function DocPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  const { user, loading } = useAuth()
  // 메뉴의 「도움말」은 고른 강아지(?dog=)를 들고 온다 — 돌아갈 때도 그 강아지로 (2026-10-18 점검)
  const [params] = useSearchParams()
  const back = params.get('dog') ? `/today?${new URLSearchParams({ dog: params.get('dog')! })}` : '/today'
  return (
    <div className="doc">
      <header className="shell-top"><Link className="brand" to="/">견강하게</Link><span className="top-actions"><ThemeToggle />{!loading && (user ? <Link className="muted small" to={back}>오늘로 돌아가기</Link> : <Link className="muted small" to="/login">로그인</Link>)}</span></header>
      <main className="doc-main">
        <h1>{title}</h1>
        <p className="muted small">마지막으로 고친 날 {updated}</p>
        {children}
        <p className="muted small"><Link to="/terms">이용 안내</Link> · <Link to="/privacy">개인정보처리방침</Link> · <Link to="/help">도움말</Link> · 문의 goolguk1@gmail.com</p>
      </main>
    </div>
  )
}
