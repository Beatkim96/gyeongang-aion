// 「계정 삭제(탈퇴)」 /me/delete (2026-12-08 진기 — 「내 정보」에서 빼고 도움말의 「내 정보를 지우려면?」에서 들어오게).
// 화면은 DeleteAccount 그대로. 강아지 목록을 다 읽은 뒤에만 보여 준다 (관리자 막힘을 미리 알려 주려고) — 끊겨 있으면 못 한다.
import { Link } from 'react-router-dom'
import { useDogs } from '../lib/dogs'
import AppLayout from '../components/AppLayout'
import DeleteAccount from '../components/DeleteAccount'
import { Card, ErrorText, Loading } from '../components/ui'

export default function AccountDeletePage() {
  const { dogs, loading, stalled, offline, offlineBanner, error } = useDogs()
  return <AppLayout title="계정 삭제(탈퇴)" offline={offlineBanner}>
    <div className="stack me-page">
      <ErrorText message={error} />
      {loading ? <Loading slow={stalled} />
        : offline ? <Card><p className="muted">지금은 연결이 끊겨 있어요. 연결된 뒤에 탈퇴할 수 있어요.</p></Card>
        : !error && <DeleteAccount dogs={dogs} />}
      <p className="small"><Link className="link" to="/me">내 정보로</Link></p>
    </div>
  </AppLayout>
}
