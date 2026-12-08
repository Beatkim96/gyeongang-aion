// 개 정보 고치기. 🔴 고친 칸만 보낸다 — members · inviteCode · createdAt · dailyFeed 는 위 정보 폼이 건드리지 않는다.
// dailyFeed 는 아래 「매일 자동 기록」(DailyFeedForm) 이 따로 저장한다 (2026-10-27 기능 2차 A). vetPlan 은 「병원에서 받은 양」(VetPlanForm) 이 (2026-11-16)
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { collection, deleteField, doc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import AppLayout from '../components/AppLayout'
import DogForm, { type DogValues } from '../components/DogForm'
import DailyFeedForm from '../components/DailyFeedForm'
import VetPlanForm from '../components/VetPlanForm'
import LeaveDog from '../components/LeaveDog'
import { Card, ErrorText, Loading } from '../components/ui'

export default function DogEditPage() {
  const { dogId } = useParams()
  const { user } = useAuth()
  const { dogs, loading, stalled, offline, offlineBanner, error: dogsError } = useDogs()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dog = dogs.find(item => item.id === dogId)
  const { hash } = useLocation()
  // 홈 「병원에서 받은 양 적기」 링크(#vet-plan) — SPA 라 브라우저가 스스로 스크롤하지 않는다
  useEffect(() => { if (dog && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }) }, [dog, hash])
  if (loading) return <AppLayout title="정보 고치기"><Loading slow={stalled} /></AppLayout>
  if (dogsError) return <AppLayout title="정보 고치기"><ErrorText message={dogsError} /></AppLayout>
  // 내 강아지가 아니거나 없는 id — 둘을 구분해서 알려주지 않는다
  if (!dog && offline) return <AppLayout title="정보 고치기" offline><Card><p className="muted">이 기기에 저장된 강아지 정보가 아직 없어요. 연결되면 바로 불러와요.</p></Card></AppLayout>
  if (!dog) return <AppLayout title="정보 고치기">
    <Card><h2>강아지를 찾을 수 없어요</h2><p><Link className="link" to="/dogs">건강으로 가기</Link></p></Card>
  </AppLayout>
  async function submit(values: DogValues) {
    if (!dog || busy) return
    const changes: Record<string, unknown> = {}
    if (values.name !== dog.name) changes.name = values.name
    if (values.weightKg !== dog.weightKg) changes.weightKg = values.weightKg
    if (values.birthYm !== dog.birthYm) changes.birthYm = values.birthYm
    if (values.neutered !== dog.neutered) changes.neutered = values.neutered
    if (values.walkMinPerDay !== dog.walkMinPerDay) changes.walkMinPerDay = values.walkMinPerDay
    if (values.breed !== (dog.breed ?? '')) changes.breed = values.breed ? values.breed : deleteField() // 비우면 칸 자체를 지운다
    if (values.sex !== (dog.sex ?? '')) changes.sex = values.sex ? values.sex : deleteField() // 「고르지 않음」이면 칸을 지운다
    // 다 크면 몇 kg — 칸이 보일 때(12개월 미만)만 바꾼다. 비우면 칸을 지운다 (2026-10-30 기능 4차 C)
    if (values.expectedAdultKg !== undefined && values.expectedAdultKg !== (dog.expectedAdultKg ?? null))
      changes.expectedAdultKg = values.expectedAdultKg == null ? deleteField() : values.expectedAdultKg
    if (Object.keys(changes).length === 0) { navigate(`/dogs?dog=${encodeURIComponent(dog.id)}`); return }
    setBusy(true); setError('')
    try {
      // 2026-11-29 점검 B12: 체중을 여기서 바꾸면 체중 기록도 한 줄 남긴다 — 예전엔 dogs.weightKg 만 바뀌어
      // 그래프의 최근 값과 계산 체중이 달랐고, 나중에 최근 기록을 고치면 체중이 예고 없이 바뀌었다. 체중 화면과 같은 모양(kg·at·by)
      const batch = writeBatch(db)
      batch.update(doc(db, 'dogs', dog.id), changes)
      if ('weightKg' in changes && user) batch.set(doc(collection(db, 'dogs', dog.id, 'weights')), { kg: values.weightKg, at: serverTimestamp(), by: user.uid })
      await batch.commit()
      navigate(`/dogs?dog=${encodeURIComponent(dog.id)}`)
    } catch (e) { setError(friendlyError(e)); setBusy(false) }
  }
  return <AppLayout title={`${dog.name} 정보 고치기`} offline={offlineBanner}>
    <p className="muted small lead">체중이 바뀌면 하루 권장 열량도 새로 계산돼요.</p>
    <div className="cols">
      <Card><DogForm initial={dog} busy={busy} error={error} submitLabel="저장" onSubmit={submit} /></Card>
      <div className="stack">
        {/* 병원에서 받은 양 (2026-11-16 인터뷰 근거 기능 1) — 홈 「병원에서 정해 준 양이 있다면…」 문장이 #vet-plan 으로 온다 */}
        <Card><VetPlanForm key={`vet:${dog.id}`} dogId={dog.id} current={dog.vetPlan} /></Card>
        <Card><DailyFeedForm key={dog.id} dogId={dog.id} current={dog.dailyFeed} /></Card>
        {/* 강아지 등록 제거 (11/19) — 맨 아래 작은 링크. 누르면 한 번 더 묻는다 */}
        <LeaveDog key={`leave:${dog.id}`} dogId={dog.id} name={dog.name} members={dog.members} />
      </div>
    </div>
  </AppLayout>
}
