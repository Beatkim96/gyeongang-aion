// 음식 관리 상단 탭 「조건으로 찾기 | 숫자로 비교」 (2026-10-30 기능 4차 E). 링크 두 개 — 화면 주소가 바뀐다.
// 링크 이름 「조건으로 찾기」는 기존 자동 시험(v2 2-b)이 쓰므로 바꾸지 않는다. 아이콘은 aria-hidden — 접근성 이름은 글자 그대로.
// 2026-11-05 「유하게」: 연파랑 바탕 안의 알약 두 개. 현재 화면은 흰 알약 + 그림자 (모양은 screens.css .foods-tabs)
import { Link, useLocation, useSearchParams } from 'react-router-dom'

const ICON = {
  find: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-3.6-3.6" /></svg>,
  toxic: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4 3 20h18zM12 10v4M12 17.5v.01" /></svg>,
  compare: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v16M4 20h16M5 8h14" /><path d="m7 8-3 6a3 3 0 0 0 6 0zM17 8l-3 6a3 3 0 0 0 6 0z" /></svg>,
}

export default function FoodsTabs() {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const q = params.get('dog') ? `?${new URLSearchParams({ dog: params.get('dog')! })}` : ''
  const tabs = [{ to: '/foods/find', label: '조건으로 찾기', icon: ICON.find }, { to: '/foods/compare', label: '숫자로 비교', icon: ICON.compare },
    // 12/5: 홈 바로가기에 있던 위험 식품은 「음식」 안으로 (사람 음식을 줘도 되나 확인하는 곳)
    { to: '/foods/toxic', label: '위험 식품', icon: ICON.toxic }]
  return <nav className="tabs foods-tabs" aria-label="공용 제품 보기">
    {tabs.map(t => <Link key={t.to} to={`${t.to}${q}`} aria-current={pathname === t.to ? 'page' : undefined}>{t.icon}{t.label}</Link>)}
  </nav>
}
