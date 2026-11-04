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
import './styles/tokens.css'
import './styles/base.css'
import './styles/ui.css'
// 공용 스타일 뒤에 불러온다 — 랜딩 전용 스타일(landing.css)이 공용 부품 모양을 덮어쓸 수 있게
import LandingPage from './pages/LandingPage'
import { captureInstallPrompt } from './lib/pwa'

// 「홈 화면에 추가」 이벤트는 페이지가 열릴 때 한 번만 온다 — 화면을 그리기 전에 받아 둔다
captureInstallPrompt()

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
const FindFoodsPage = lazyPage(() => import('./pages/FindFoodsPage'))
const SymptomsPage = lazyPage(() => import('./pages/SymptomsPage'))
const ComparePage = lazyPage(() => import('./pages/ComparePage'))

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
          <Route element={<RequireAuth />}>
            <Route path="/dogs/new" element={<DogRegistration />} />
            <Route path="/dogs" element={<DogsPage />} />
            <Route path="/dogs/:dogId/edit" element={<DogEditPage />} />
            <Route path="/dogs/:dogId/weight" element={<WeightPage />} />
            <Route path="/today" element={<TodayPage />} />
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
