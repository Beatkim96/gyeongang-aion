import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { addDoc, arrayUnion, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import AppLayout from '../components/AppLayout'
import DogForm, { type DogValues } from '../components/DogForm'
import { Card } from '../components/ui'
import dogScale from '../assets/3d/dog_scale.webp'

export default function DogRegistration() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // 개 저장 후 사용자 목록 갱신만 실패한 경우, 재시도 때 같은 개를 연결한다.
  const [createdId, setCreatedId] = useState<string | null>(null)
  async function submit({ name, weightKg, birthYm, neutered, walkMinPerDay, breed, sex, expectedAdultKg }: DogValues) {
    if (!user || busy) return
    setBusy(true); setError('')
    try {
      let savedId = createdId
      if (!createdId) {
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
        const inviteCode = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => alphabet[b % alphabet.length]).join('')
        const ref = await addDoc(collection(db, 'dogs'), { name, weightKg, birthYm, neutered, walkMinPerDay, ...(breed ? { breed } : {}), ...(sex ? { sex } : {}), ...(expectedAdultKg != null ? { expectedAdultKg } : {}), members: [user.uid], inviteCode, createdAt: serverTimestamp() })
        setCreatedId(ref.id)
        savedId = ref.id
      }
      await updateDoc(doc(db, 'users', user.uid), { dogs: arrayUnion(savedId) })
      navigate(`/today?dog=${encodeURIComponent(savedId!)}`, { replace: true })
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  return <AppLayout title="우리 개 등록">
    <p className="muted">하루 권장 열량을 계산하는 데 쓰여요.</p>
    <p className="muted small">가족이 이미 등록했나요? <Link className="link" to="/dogs">초대 코드로 합류하기</Link></p>
    <div className="cols">
    <Card>
      <DogForm busy={busy} disabled={!!createdId} validate={!createdId} error={error} submitLabel={createdId ? '목록 연결 다시 시도' : '등록하고 오늘 보기'} onSubmit={submit}>
        {createdId && <p>강아지는 저장됐어요. 아래 버튼으로 내 목록 연결을 다시 시도해 주세요.</p>}
      </DogForm>
    </Card>
    <Card tone="sky" className="side-art">
      <img className="art" src={dogScale} alt="" width="311" height="440" style={{ width: 150 }} />
      <h2>이 숫자들은 어디에 쓰이나요?</h2>
      <p className="small">체중 · 나이 · 중성화 여부 · 산책 시간으로 <b>하루 권장 열량</b>을 계산해요. 그 밖의 용도로는 쓰지 않아요.</p>
      <p className="small">체중이 바뀌면 권장 열량도 달라져요. 『우리 강아지』에서 고칠 수 있어요.</p>
    </Card>
    </div>
  </AppLayout>
}
