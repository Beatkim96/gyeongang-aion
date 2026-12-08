// 「내 정보」 /me — 내 계정과 이 기기에 관한 것만 (2026-12-08 다시 짬. 처음 만든 건 2026-11-04).
// 남은 것: 내 이름 · 이 기기의 가족 알림 · 홈 화면에 추가 · 밝게/어둡게 · 불편한 점 · 로그아웃 · 방침/약관.
// 계정 삭제(탈퇴)는 여기 없다 — 도움말의 「내 정보를 지우려면?」 → /me/delete (2026-12-08 진기).
// 강아지마다 다른 것은 그 강아지 쪽으로 갔다 — 초대 코드 · 가족 관리 = /dogs/:id/family, 기록 알림 = /dogs/:id/alerts,
// 받은 코드로 합류 = 「강아지 등록」(/dogs/new). 여기엔 그리로 가는 줄만 남긴다 (예전에 여기서 찾던 사람용).
import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import AppLayout from '../components/AppLayout'
import FeedbackPanel from '../components/FeedbackButton'
import InstallHint from '../components/InstallHint'
import PushToggle from '../components/PushToggle'
import ThemeToggle from '../components/ThemeToggle'
import { Button, Card, ErrorText, Loading } from '../components/ui'

export default function MePage() {
  const { user, signOut } = useAuth()
  const { dogs, loading, stalled, offline, offlineBanner, error } = useDogs()
  const unknown = offline && dogs.length === 0
  const [feedback, setFeedback] = useState(false)
  // 예전 주소 /me?reminder=<dogId> (오늘 화면의 「알람 켤까요?」) — 그 강아지의 알림 화면으로 넘긴다
  const [params] = useSearchParams()
  const reminderDog = params.get('reminder')
  if (reminderDog && dogs.some(d => d.id === reminderDog)) return <Navigate to={`/dogs/${encodeURIComponent(reminderDog)}/alerts?open=1`} replace />
  const name = user?.displayName ?? '이름 없음'
  return <AppLayout title="내 정보" offline={offlineBanner || unknown}>
    <ErrorText message={error} />
    <div className="stack me-page">
      <Card className="me-head">
        <span className="avatar me-avatar" aria-hidden="true">{name.slice(0, 1)}</span>
        <div className="me-who"><b className="break">{name}</b>{user?.email && <span className="muted small break">{user.email}</span>}</div>
      </Card>
      {!loading && dogs.length > 0 && <PushToggle family={dogs.some(d => d.members.length >= 2)} />}
      <InstallHint />
      <Card>
        <h2>강아지별 설정</h2>
        <p className="muted small">초대 코드 · 함께하는 가족 · 기록 알림은 강아지마다 따로예요.</p>
        {loading ? <Loading slow={stalled} /> : unknown
          ? <p className="muted small">이 기기에 저장된 강아지 정보가 아직 없어요. 연결되면 바로 불러와요.</p>
          : dogs.length === 0
          ? <p className="small">등록된 강아지가 없어요. <Link className="link" to="/dogs/new">강아지 등록</Link></p>
          : <ul className="me-dogs" aria-label="강아지별 설정">{dogs.map(dog => <li key={dog.id}>
            <b className="break">{dog.name}</b>
            <span className="row">
              <Link className="btn btn-secondary quiet-row-btn" aria-label={`${dog.name} 가족`} to={`/dogs/${encodeURIComponent(dog.id)}/family`}>가족</Link>
              <Link className="btn btn-secondary quiet-row-btn" aria-label={`${dog.name} 알림`} to={`/dogs/${encodeURIComponent(dog.id)}/alerts`}>알림</Link>
            </span>
          </li>)}</ul>}
        <p className="small">초대 코드를 받았나요? <Link className="link" to="/dogs/new">강아지 등록 화면의 「초대 코드 넣기」</Link></p>
      </Card>
      <Card>
        <h2>보기</h2>
        <div className="me-theme"><ThemeToggle /><span>밝게 / 어둡게</span></div>
      </Card>
      {feedback && <FeedbackPanel onClose={() => setFeedback(false)} />}
      <div className="row">
        <Button variant="secondary" aria-expanded={feedback} onClick={() => setFeedback(true)}>불편한 점 알려주기</Button>
        <Button variant="secondary" onClick={() => void signOut()}>로그아웃</Button>
      </div>
      <p className="small row me-docs"><Link className="link" to="/privacy">개인정보처리방침</Link><Link className="link" to="/terms">이용 안내</Link></p>
    </div>
  </AppLayout>
}
