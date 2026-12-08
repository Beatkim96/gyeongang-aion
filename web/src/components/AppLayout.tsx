// 로그인 뒤 모든 화면의 틀. 폰은 아래 탭, PC 는 왼쪽 사이드바. 메뉴 항목은 이 파일 한 곳에만 있다.
// 2026-11-04 개편: 「오늘」「기록」 항목은 없앴다 — 오늘은 홈이 됐고 기록은 홈의 큰 버튼. 불편한 점·로그아웃·밝게/어둡게는 「내 정보」(/me).
// 2026-11-05 진기: 도움말·내 정보는 「그렇게 중요한 기능이 아니다」 → 메뉴에서 빼고 **오른쪽 위 작은 버튼 둘**(찬보 시안의 종·아바타 자리)로.
//   오른쪽 위 묶음은 별도 nav aria-label="바로가기" — e2e 가 그 이름으로 찾는다.
// 2026-12-05 진기 「매일 일어나는 곳과 가끔 일어나는 곳을 분리」: 메뉴는 큰 주제 3개 — **오늘**(매일: 먹은 열량 · 기록 · 이번 주) · **음식**(가끔: 내 음식 · 성분표 촬영 · 비교 · 찾기 · 위험 식품)
//   · **건강**(드물게: 체중 · 예방접종 · 병원 기록 · 증상 · 건강 정보). 예전 「성분표」 칸은 행동 하나라 뺐다 — 음식 안의 「음식 등록하기」로 간다.
//   탭 이름은 한 단어(HIG), 탭은 3~5개(Material · NN/g). 커뮤니티는 기능이 생길 때 네 번째 칸으로 (없는 걸 보여주지 않는다).
import type { ReactNode } from 'react'
import { Link, NavLink, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useDocumentTitle } from '../lib/documentTitle'
// 브랜드 = 비숑 얼굴 (2026-11-04 마스코트 세트)
import dogFace from '../assets/3d/dog_face.webp'
import dogPeek from '../assets/3d/dog_peek.webp'
import Wordmark from './Wordmark'
import DailyTip, { reopenDailyTip, useDailyTipClosed } from './DailyTip'
import { dismissQueuedFailure, useQueuedFailure } from '../lib/queuedFailure'
import { Button, ErrorText, OfflineBanner } from './ui'

const ICON: Record<string, ReactNode> = {
  home: <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  foods: <path d="M3 10h18a1 1 0 0 1 1 1 8 8 0 0 1-4.5 7.2V20a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-1.8A8 8 0 0 1 2 11a1 1 0 0 1 1-1zm1.6-3.5a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0zM10 4.5a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0zm5.4 2a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0z" />,
  care: <path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11zm-1-12v2H9v2h2v2h2v-2h2v-2h-2V9z" />,
  help: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1 13h2v2h-2zm1-10a3.5 3.5 0 0 1 3.5 3.5c0 1.6-1 2.3-1.8 2.9-.6.4-.7.7-.7 1.6h-2c0-1.7.5-2.4 1.4-3 .7-.5 1.1-.8 1.1-1.5a1.5 1.5 0 0 0-3 0h-2A3.5 3.5 0 0 1 12 6z" />,
}

// pet: 제목 줄 오른쪽에 두는 그 화면의 비숑 (11/5 멘토 「캐릭터를 장마다 설명 요소로」). 화면 안에 이미 비숑 카드가 있는 곳(홈·음식 관리·내 정보·강아지 정보)은 비운다
// offline: 캐시로 보여 주는 중이면 맨 위에 띠 (2026-11-29 B1 — lib/dogs.ts offlineBanner)
export default function AppLayout({ title, pet, offline, children }: { title: string; pet?: string; offline?: boolean; children: ReactNode }) {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const tipClosed = useDailyTipClosed()
  const queuedFailure = useQueuedFailure()
  useDocumentTitle(title) // 11/29 접근성 A7: 탭 제목도 화면마다
  const { dogId: pathDog } = useParams()
  // 2026-11-29 점검 B2: 하위 화면(/dogs/:dogId/weight 등)은 강아지가 ?dog= 가 아니라 경로에 있다 → 그것도 본다.
  // 예전엔 콩이의 체중 화면에서 「우리 강아지」를 누르면 첫째 홈으로 가서, 그대로 기록하면 다른 강아지에 들어갔다
  const dog = params.get('dog') ?? pathDog ?? null
  // 강아지가 2마리 이상일 때 고른 강아지를 메뉴 이동 내내 들고 다닌다 — 빠지면 다른 강아지에 기록이 들어갔다 (2026-10-18 점검)
  const withDog = (path: string) => (dog ? `${path}?${new URLSearchParams({ dog })}` : path)
  const items = [
    { to: withDog('/today'), key: 'home', label: '오늘' },
    { to: withDog('/foods/manage'), key: 'foods', label: '음식' },
    { to: withDog('/dogs'), key: 'care', label: '건강' },
  ]
  // 지금 화면이 어느 주제 안인가 — 하위 화면(기록 추가 · 성분표 촬영 · 체중 기록 …)에서도 그 주제 칸에 불이 켜진다
  const { pathname } = useLocation()
  const section = pathname.startsWith('/foods') ? 'foods' : pathname.startsWith('/dogs') ? 'care' : pathname === '/today' || pathname.startsWith('/records') || pathname === '/stats' ? 'home' : null
  const name = user?.displayName ?? '이름 없음'
  // 브랜드 — 폰은 위 띠, PC 는 옆 메뉴 맨 위. 같은 것을 두 군데서 쓴다
  const brand = <Link className="brand" to={withDog('/today')}>
    <img src={dogFace} alt="" width="36" height="36" />
    <span className="brand-text"><b><Wordmark /></b><small>봉투 한 장이면, 오늘 몇 kcal</small></span>
  </Link>
  return (
    <div className="shell">
      {/* 11/29 접근성 A8: 키보드 첫 칸 = 「본문으로」 (평소엔 안 보이고 Tab 으로 왔을 때만) */}
      <a className="skip-link" href="#main">본문으로</a>
      <header className="shell-top">{brand}</header>
      <nav className="nav" aria-label="메뉴">
        <div className="nav-extra">{brand}</div>
        {items.map(i => (
          <Link key={i.key} to={i.to} className={section === i.key ? 'active' : undefined} aria-current={section === i.key ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{ICON[i.key]}</svg>{i.label}
          </Link>
        ))}
        {/* PC 옆 메뉴 맨 아래: 선반(연한 판) 위에 턱을 괸 비숑 — 그림이 발에서 끝나는 포즈라 선반 위에 얹으면 잘린 데가 없다 (11/5 진기 「밑이 잘린다」). 폰에선 CSS 가 숨긴다 */}
        <DailyTip variant="bubble" />
        {/* 「오늘은 닫기」 한 날엔 비숑을 누르면 한마디가 다시 나온다 (11/19 진기). 열려 있을 땐 그냥 그림 */}
        <div className="nav-pet">
          {tipClosed
            ? <button type="button" className="pet-btn" onClick={reopenDailyTip} aria-label="오늘의 한마디 다시 보기" title="오늘의 한마디 다시 보기"><img src={dogPeek} alt="" width="880" height="690" /></button>
            : <img src={dogPeek} alt="" width="880" height="690" />}
          <span className="nav-shelf" aria-hidden="true" />
        </div>
      </nav>
      {/* 오른쪽 위 — 도움말(?) · 내 아바타(내 정보). 폰·PC 둘 다 화면 오른쪽 위 구석 (position: absolute).
          11/29 A8: 화면 위치는 그대로, DOM 은 메뉴 뒤로 — Tab 순서가 브랜드 → 메뉴 → 바로가기 → 본문 */}
      <nav className="quick" aria-label="바로가기">
        <NavLink className="quick-btn" to={withDog('/help')} aria-label="도움말" title="도움말" end>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{ICON.help}</svg>
        </NavLink>
        <NavLink className="quick-btn quick-me" to={withDog('/me')} aria-label="내 정보" title={`내 정보 · ${name}`} end>
          <span className="avatar" aria-hidden="true">{name.slice(0, 1)}</span>
        </NavLink>
      </nav>
      <main className="shell-main" id="main" tabIndex={-1}>
        {offline && <OfflineBanner />}
        {queuedFailure && <div className="stack" style={{ gap: 8 }}>
          <ErrorText message="인터넷이 끊긴 동안 남긴 기록이 저장되지 않았어요. 기기의 날짜와 시간을 확인하고 다시 기록해 주세요." />
          <Button variant="secondary" onClick={dismissQueuedFailure}>확인했어요</Button>
        </div>}
        <div className="page-head"><h1 className="break">{title}</h1>{pet && <img className="page-pet" src={pet} alt="" loading="eager" />}</div>
        {children}
      </main>
    </div>
  )
}
