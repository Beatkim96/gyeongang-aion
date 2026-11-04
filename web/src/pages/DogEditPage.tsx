// 개 정보 고치기. 🔴 고친 칸만 보낸다 — members · inviteCode · createdAt · dailyFeed 는 위 정보 폼이 건드리지 않는다.
// dailyFeed 는 아래 「매일 자동 기록」(DailyFeedForm) 이 따로 저장한다 (2026-10-27 기능 2차 A).
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deleteField, doc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import AppLayout from '../components/AppLayout'
import DogForm, { type DogValues } from '../components/DogForm'
import DailyFeedForm from '../components/DailyFeedForm'
import { Card, ErrorText, Loading } from '../components/ui'

export default function DogEditPage() {
  const { dogId } = useParams()
  const { dogs, loading, error: dogsError } = useDogs()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dog = dogs.find(item => item.id === dogId)
  if (loading) return <AppLayout title="정보 고치기"><Loading /></AppLayout>
  if (dogsError) return <AppLayout title="정보 고치기"><ErrorText message={dogsError} /></AppLayout>
  // 내 강아지가 아니거나 없는 id — 둘을 구분해서 알려주지 않는다
  if (!dog) return <AppLayout title="정보 고치기">
    <Card><h2>강아지를 찾을 수 없어요</h2><p><Link className="link" to="/dogs">우리 강아지로 가기</Link></p></Card>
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
    if (Object.keys(changes).length === 0) { navigate('/dogs'); return }
    setBusy(true); setError('')
    try {
      await updateDoc(doc(db, 'dogs', dog.id), changes)
      navigate('/dogs')
    } catch (e) { setError(friendlyError(e)); setBusy(false) }
  }
  return <AppLayout title={`${dog.name} 정보 고치기`}>
    <p className="muted">체중이 바뀌면 하루 권장 열량도 새로 계산돼요.</p>
    <div className="cols">
      <Card><DogForm initial={dog} busy={busy} error={error} submitLabel="저장" onSubmit={submit} /></Card>
      <Card><DailyFeedForm key={dog.id} dogId={dog.id} current={dog.dailyFeed} /></Card>
    </div>
  </AppLayout>
}
