// 「알림」 /dogs/:dogId/alerts (2026-12-08) — 건강 화면의 그 강아지 칸에서 온다. 예전엔 「내 정보」에서 강아지를 다시 골라야 했다.
// 위: 이 기기의 가족 알림(PushToggle — 기록 알림도 이게 켜져 있어야 온다. 「내 정보」에도 같은 칸이 있다) · 아래: 이 강아지의 기록 알림.
// ?open=1 — 오늘 화면의 「알람 켤까요?」에서 왔을 때 시각 고르기를 펼친 채로 (예전 /me?reminder=<dogId>)
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useDogs } from '../lib/dogs'
import AppLayout from '../components/AppLayout'
import PushToggle from '../components/PushToggle'
import ReminderCard from '../components/ReminderCard'
import { Card, ErrorText, LinkButton, Loading } from '../components/ui'

export default function DogAlertsPage() {
  const { dogId } = useParams()
  const [params] = useSearchParams()
  const { dogs, loading, stalled, offline, offlineBanner, error } = useDogs()
  const dog = dogs.find(item => item.id === dogId)
  if (loading) return <AppLayout title="알림"><Loading slow={stalled} /></AppLayout>
  if (error) return <AppLayout title="알림"><ErrorText message={error} /></AppLayout>
  if (!dog && offline) return <AppLayout title="알림" offline><Card><p className="muted">이 기기에 저장된 강아지 정보가 아직 없어요. 연결되면 바로 불러와요.</p></Card></AppLayout>
  if (!dog) return <AppLayout title="알림">
    <Card><h2>강아지를 찾을 수 없어요</h2><p><Link className="link" to="/dogs">건강으로 가기</Link></p></Card>
  </AppLayout>
  return <AppLayout title={`${dog.name} 알림`} offline={offlineBanner}>
    <div className="stack me-page">
    <PushToggle family={dog.members.length >= 2} />
    <ReminderCard key={dog.id} dogs={[dog]} startDogId={params.get('open') ? dog.id : null} />
    <LinkButton variant="secondary" to={`/dogs?dog=${dog.id}`}>건강으로</LinkButton>
    </div>
  </AppLayout>
}
