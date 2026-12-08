import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import { createDog } from '../lib/createDog'
import { ensureSampleDog, SAMPLE_DOG } from '../lib/sampleDog'
import { friendlyError } from '../lib/errors'
import AppLayout from '../components/AppLayout'
import DogForm, { type DogValues } from '../components/DogForm'
import JoinDogForm from '../components/JoinDogForm'
import { Button, Card, ErrorText } from '../components/ui'
import dogScale from '../assets/3d/dog_scale.webp'

export default function DogRegistration() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // 예시 강아지 (11/19 경진대회) — 강아지가 없거나 먼저 둘러보고 싶은 분용. 계정마다 1마리
  const { dogs, confirmed } = useDogs()
  const [sampleBusy, setSampleBusy] = useState(false)
  const [sampleError, setSampleError] = useState('')
  async function startSample() {
    if (!user || sampleBusy || busy || !confirmed) return
    setSampleBusy(true); setSampleError('')
    try { const id = await ensureSampleDog(user.uid, dogs); navigate(`/today?dog=${encodeURIComponent(id)}`, { replace: true }) }
    catch (e) { setSampleError(friendlyError(e)); setSampleBusy(false) }
  }
  async function submit({ name, weightKg, birthYm, neutered, walkMinPerDay, breed, sex, expectedAdultKg }: DogValues) {
    if (!user || busy) return
    setBusy(true); setError('')
    try {
      // 만들기와 목록 붙이기는 한 트랜잭션이다 (lib/createDog.ts) — 반쪽만 저장되는 일이 없다
      // 초대 코드는 넣지 않는다 — 관리자가 그 강아지의 「가족」 화면에서 「초대 코드 만들기」를 누르면 서버가 겹치지 않게 뽑는다 (2026-11-29 보안 점검 L3, 규칙이 막는다)
      const id = await createDog(user.uid, { name, weightKg, birthYm, neutered, walkMinPerDay, ...(breed ? { breed } : {}), ...(sex ? { sex } : {}), ...(expectedAdultKg != null ? { expectedAdultKg } : {}) })
      navigate(`/today?dog=${encodeURIComponent(id)}`, { replace: true })
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  return <AppLayout title="우리 개 등록">
    <p className="muted small lead">하루 권장 열량을 계산하는 데 쓰여요. 가족이 이미 등록했다면 새로 등록하지 말고 아래 「초대 코드 넣기」로 합류해 주세요.</p>
    {/* 받은 코드로 합류 (2026-12-08 「내 정보」에서 옮김) */}
    <Card><JoinDogForm /></Card>
    <Card tone="butter" className="sample-dog-card">
      <div className="sample-dog" role="group" aria-label="예시 강아지">
        <div className="stack" style={{ gap: 4 }}>
          <h2>먼저 둘러보고 싶다면</h2>
          <p className="small">{SAMPLE_DOG.breed} · {SAMPLE_DOG.ageYears}살 · 수컷 · 중성화 · {SAMPLE_DOG.weightKg} kg 예시 강아지로 바로 써 볼 수 있어요. 진짜 강아지는 나중에 따로 등록하면 돼요.</p>
        </div>
        <Button variant="secondary" disabled={sampleBusy || busy || !confirmed} onClick={startSample}>{sampleBusy ? '만드는 중…' : '예시 강아지로 시작하기'}</Button>
      </div>
      <ErrorText message={sampleError} />
    </Card>
    <div className="cols">
    <Card>
      <DogForm busy={busy} validate error={error} submitLabel="등록하고 오늘 보기" onSubmit={submit}>
      </DogForm>
    </Card>
    <Card tone="sky" className="side-art">
      <img className="art" src={dogScale} alt="" width="311" height="440" style={{ width: 150 }} />
      <h2>이 숫자들은 어디에 쓰이나요?</h2>
      <p className="small">체중 · 나이 · 중성화 여부 · 산책 시간으로 <b>하루 권장 열량</b>을 계산해요. 그 밖의 용도로는 쓰지 않아요.</p>
      <details className="more">
        <summary>나중에 고칠 수 있나요</summary>
        <p>체중이 바뀌면 권장 열량도 달라져요. 「건강」의 「정보 고치기」에서 고칠 수 있어요.</p>
      </details>
    </Card>
    </div>
  </AppLayout>
}
