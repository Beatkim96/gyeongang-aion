import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import AuthProvider from './lib/AuthProvider'
import { lazyPage } from './lib/lazyPage'
import RequireAuth from './components/RequireAuth'
import KakaoGate from './components/KakaoGate'
import ErrorBoundary from './components/ErrorBoundary'
import PageLoading from './components/PageLoading'
import NotFoundPage from './pages/NotFoundPage'
import './styles/fonts-pretendard.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/ui.css'
import './styles/home.css'
import './styles/screens.css'
import './styles/display-font.css'
// 공용 스타일 뒤에 불러온다 — 랜딩 전용 스타일(landing.css)이 공용 부품 모양을 덮어쓸 수 있게
import LandingPage from './pages/LandingPage'
import { captureInstallPrompt } from './lib/pwa'
import { startOfflineApp } from './lib/offlineApp'
import { canonicalUrl, moveIfOldAddress, noteMovedArrival } from './lib/siteOrigin'
import { wasSignedIn } from './lib/signedInHint'

// 11/29 성능 P2: 주아 글꼴 @font-face 174개(약 110 kB)는 화면을 막는 첫 CSS 에서 빼서 따로 늦게 받는다 — font-display: swap 이라
// 받기 전엔 본문 글꼴로 보이다가 바뀐다. 제목 글꼴 이름(--font-display)은 tokens.css 그대로
void import('./styles/fonts-jua.css')

// 옛 주소(web.app)에서 넘어온 탭이면 표시를 기억해 둔다 (로그인 화면이 한 번 안내)
noteMovedArrival()
// 「홈 화면에 추가」 이벤트는 페이지가 열릴 때 한 번만 온다 — 화면을 그리기 전에 받아 둔다
captureInstallPrompt()
// 옛 주소(web.app)면 정리한 뒤 공식 주소로 넘긴다 (2026-12-04 gyeongang.com, lib/siteOrigin.ts) — 그동안은 앱도 워커도 켜지 않는다
const onOldAddress = canonicalUrl(window.location.href) !== null
// 끊긴 채 열어도 앱이 뜨게 — 실제 일은 화면이 다 뜬 뒤에 한다 (개발 서버·e2e 에서는 안 켜진다)
if (!onOldAddress) startOfflineApp()

const LoginPage = lazyPage(() => import('./pages/LoginPage'))
const DogRegistration = lazyPage(() => import('./pages/DogRegistration'))
const DogEditPage = lazyPage(() => import('./pages/DogEditPage'))
const DogsPage = lazyPage(() => import('./pages/DogsPage'))
const TodayPage = lazyPage(() => import('./pages/TodayPage'))
const FoodsPage = lazyPage(() => import('./pages/FoodsPage'))
const LabelScanPage = lazyPage(() => import('./pages/LabelScanPage'))
const RecordNewPage = lazyPage(() => import('./pages/RecordNewPage'))
const ToxicFoodsPage = lazyPage(() => import('./pages/ToxicFoodsPage'))
const PrivacyPage = lazyPage(() => import('./pages/PrivacyPage'))
const TermsPage = lazyPage(() => import('./pages/TermsPage'))
const HelpPage = lazyPage(() => import('./pages/HelpPage'))
const StatsPage = lazyPage(() => import('./pages/StatsPage'))
const WeightPage = lazyPage(() => import('./pages/WeightPage'))
const VetDocsPage = lazyPage(() => import('./pages/VetDocsPage'))
const FindFoodsPage = lazyPage(() => import('./pages/FindFoodsPage'))
const SymptomsPage = lazyPage(() => import('./pages/SymptomsPage'))
const HealthInfoPage = lazyPage(() => import('./pages/HealthInfoPage'))
const ComparePage = lazyPage(() => import('./pages/ComparePage'))
const MePage = lazyPage(() => import('./pages/MePage'))
const DogFamilyPage = lazyPage(() => import('./pages/DogFamilyPage'))
const DogAlertsPage = lazyPage(() => import('./pages/DogAlertsPage'))
const AccountDeletePage = lazyPage(() => import('./pages/AccountDeletePage'))
const VaccinesPage = lazyPage(() => import('./pages/VaccinesPage'))
// A5-2 AI 전화 실험실 — 운영자(허용 uid)만. 메뉴 없음, 아니면 화면이 스스로 「없는 화면」을 보인다 (로그인 안내로도 안 보낸다)
const CallLabPage = lazyPage(() => import('./pages/CallLabPage'))

function render() {
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider><BrowserRouter><KakaoGate>
        {/* 화면 조각을 받는 동안 — 금방이면 안 보이고 길어질 때만 「불러오는 중」 (PageLoading) */}
        <Suspense fallback={<PageLoading />}><Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route path="/symptoms" element={<SymptomsPage />} />
          <Route path="/symptoms/:id" element={<SymptomsPage />} />
          <Route path="/health" element={<HealthInfoPage />} />
          <Route path="/lab/call" element={<CallLabPage />} />
          <Route element={<RequireAuth />}>
            <Route path="/dogs/new" element={<DogRegistration />} />
            <Route path="/dogs" element={<DogsPage />} />
            <Route path="/dogs/:dogId/edit" element={<DogEditPage />} />
            <Route path="/dogs/:dogId/weight" element={<WeightPage />} />
            <Route path="/dogs/:dogId/vaccines" element={<VaccinesPage />} />
            <Route path="/dogs/:dogId/vet-docs" element={<VetDocsPage />} />
            <Route path="/dogs/:dogId/family" element={<DogFamilyPage />} />
            <Route path="/dogs/:dogId/alerts" element={<DogAlertsPage />} />
            <Route path="/today" element={<TodayPage />} />
            <Route path="/me" element={<MePage />} />
            <Route path="/me/delete" element={<AccountDeletePage />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/foods/manage" element={<FoodsPage />} />
            <Route path="/foods/scan" element={<LabelScanPage />} />
            <Route path="/foods/find" element={<FindFoodsPage />} />
            <Route path="/foods/compare" element={<ComparePage />} />
            <Route path="/records/new" element={<RecordNewPage />} />
            <Route path="/foods/toxic" element={<ToxicFoodsPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes></Suspense>
      </KakaoGate></BrowserRouter></AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
  )
}

if (!onOldAddress) render()
else {
  // 넘기지 않기로 했거나(끊김 · 안 올라간 기록) 준비가 실패하면 이 주소에서 평소대로 띄운다
  const stay = () => { startOfflineApp(); render() }
  void (async () => {
    if (!navigator.onLine) return stay()
    const signedIn = wasSignedIn()
    const { pendingDone, cleanupOldAddress } = await import('./lib/leaveOldAddress')
    const result = await moveIfOldAddress({
      href: window.location.href, online: navigator.onLine, wasSignedIn: signedIn,
      pendingDone, cleanup: () => cleanupOldAddress(signedIn), replace: url => window.location.replace(url),
    })
    if (result === 'stay') stay()
  })().catch(stay)
}
