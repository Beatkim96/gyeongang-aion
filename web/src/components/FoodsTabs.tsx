// 음식 관리 상단 탭 「조건으로 찾기 | 숫자로 비교」 (2026-10-30 기능 4차 E). 링크 두 개 — 화면 주소가 바뀐다.
// 링크 이름 「조건으로 찾기」는 기존 자동 시험(v2 2-b)이 쓰므로 바꾸지 않는다.
import { Link, useLocation, useSearchParams } from 'react-router-dom'

export default function FoodsTabs() {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const q = params.get('dog') ? `?${new URLSearchParams({ dog: params.get('dog')! })}` : ''
  const tabs = [{ to: '/foods/find', label: '조건으로 찾기' }, { to: '/foods/compare', label: '숫자로 비교' }]
  return <nav className="tabs" aria-label="공용 제품 보기">
    {tabs.map(t => <Link key={t.to} to={`${t.to}${q}`} aria-current={pathname === t.to ? 'page' : undefined}>{t.label}</Link>)}
  </nav>
}
