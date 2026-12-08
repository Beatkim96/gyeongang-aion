// 첫 화면. 로그인한 사람은 바로 오늘로 보낸다 — 매번 소개를 다시 볼 이유가 없다.
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { wasSignedIn } from '../lib/signedInHint'
import PageLoading from '../components/PageLoading'
import ThemeToggle from '../components/ThemeToggle'
import Hero from './landing/Hero'
import FeatureCards from './landing/FeatureCards'
import Steps from './landing/Steps'
import Principles from './landing/Principles'
import Closing from './landing/Closing'
import '../styles/landing.css'
import Wordmark from '../components/Wordmark'

export default function LandingPage() {
  const { user, loading } = useAuth()
  // 로그인 확인 중: 쓰던 사람은 곧 오늘로 갈 테니 기다리고, 처음 온 사람에겐 소개를 바로 보여준다
  if (loading && wasSignedIn()) return <PageLoading />
  if (user) return <Navigate to="/today" replace />
  return (
    <div className="land">
      <header className="land-nav"><span className="brand"><Wordmark size="lg" /></span><nav className="row small"><a className="land-how" href="#how">어떻게 쓰나요</a><ThemeToggle /><Link to="/help">도움말</Link><Link className="btn btn-primary" style={{ minHeight: 40 }} to="/login">시작하기</Link></nav></header>
      <main><Hero /><FeatureCards /><Steps /><Principles /><Closing /></main>
    </div>
  )
}
