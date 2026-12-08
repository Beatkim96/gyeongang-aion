// 방침·이용 안내·도움말의 틀. 로그인 없이 열리고 카톡 안에서도 그대로 보인다.
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import ThemeToggle from './ThemeToggle'
import { useDocumentTitle } from '../lib/documentTitle'
import Wordmark from './Wordmark'

// 「마지막으로 고친 날」은 11/25 진기 요청으로 뺐다
export default function DocPage({ title, pet, children }: { title: string; pet?: string; children: ReactNode }) {
  const { user, loading } = useAuth()
  useDocumentTitle(title) // 11/29 접근성 A7
  // 메뉴의 「도움말」은 고른 강아지(?dog=)를 들고 온다 — 돌아갈 때도 그 강아지로 (2026-10-18 점검)
  const [params] = useSearchParams()
  const back = params.get('dog') ? `/today?${new URLSearchParams({ dog: params.get('dog')! })}` : '/today'
  return (
    <div className="doc">
      <a className="skip-link" href="#main">본문으로</a>
      <header className="shell-top"><Link className="brand" to="/"><Wordmark /></Link><span className="top-actions"><ThemeToggle />{/* 11/29 접근성 A14: 밑줄 없는 흐린 글자는 링크로 안 보였다 → .link */}{!loading && (user ? <Link className="link small" to={back}>오늘로 돌아가기</Link> : <Link className="link small" to="/login">로그인</Link>)}</span></header>
      <main className="doc-main" id="main" tabIndex={-1}>
        <div className="page-head"><div><h1>{title}</h1></div>{pet && <img className="page-pet" src={pet} alt="" />}</div>
        {children}
        <p className="muted small"><Link className="link" to="/terms">이용 안내</Link> · <Link className="link" to="/privacy">개인정보처리방침</Link> · <Link className="link" to="/help">도움말</Link> · 문의 goolguk1@gmail.com</p>
      </main>
    </div>
  )
}
