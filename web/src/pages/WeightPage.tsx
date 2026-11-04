// 체중 기록·추이 (2026-10-27 기능 2차 C) — /dogs/:dogId/weight.
// 남기면 dogs/{id}.weightKg 도 같은 값으로 바꾼다 (한 번에) → 하루 권장 열량이 새 체중으로 계산된다.
// 🔴 숫자만: 늘었다·줄었다를 좋다·나쁘다로 말하지 않고, 구간·색으로도 나누지 않는다. 기록은 고치거나 지우지 않는다 (규칙).
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, writeBatch } from 'firebase/firestore'
import type { WeightRecord } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import { createUserNameLookup } from '../lib/userNames'
import { weightChart } from '../lib/weightChart'
import AppLayout from '../components/AppLayout'
import { Button, Card, EmptyState, ErrorText, Field, LinkButton, Loading } from '../components/ui'

type Row = WeightRecord & { id: string }
const W = 360, H = 170, PAD = 28
const when = (row: Row) => row.at?.toDate
  ? row.at.toDate().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  : '방금'

export default function WeightPage() {
  const { dogId } = useParams()
  const { user } = useAuth()
  const { dogs, loading, error: dogsError } = useDogs()
  const dog = dogs.find(item => item.id === dogId)
  const [rows, setRows] = useState<{ dogId: string; list: Row[] } | null>(null)
  const [names, setNames] = useState<Map<string, string>>(new Map())
  const [kg, setKg] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const lookupName = useMemo(() => createUserNameLookup(), [user?.uid])
  const ownDogId = dog?.id
  useEffect(() => {
    if (!ownDogId) return
    return onSnapshot(query(collection(db, 'dogs', ownDogId, 'weights'), orderBy('at', 'desc'), limit(100)), snap => {
      setRows({ dogId: ownDogId, list: snap.docs.map(d => ({ ...d.data() as WeightRecord, id: d.id })) })
      setError('')
    }, e => setError(friendlyError(e)))
  }, [ownDogId])
  const list = rows && rows.dogId === ownDogId ? rows.list : null
  const byKey = list ? [...new Set(list.map(r => r.by))].join(',') : ''
  useEffect(() => {
    if (!byKey) return
    let active = true
    Promise.all(byKey.split(',').map(async uid => [uid, await lookupName(uid).catch(() => '가족')] as const))
      .then(found => { if (active) setNames(new Map(found)) })
    return () => { active = false }
  }, [byKey, lookupName])

  if (loading) return <AppLayout title="체중 기록"><Loading /></AppLayout>
  if (dogsError) return <AppLayout title="체중 기록"><ErrorText message={dogsError} /></AppLayout>
  if (!dog) return <AppLayout title="체중 기록">
    <Card><h2>강아지를 찾을 수 없어요</h2><p><Link className="link" to="/dogs">우리 강아지로 가기</Link></p></Card>
  </AppLayout>

  const value = Number(kg)
  const valid = kg.trim() !== '' && Number.isFinite(value) && value > 0 && value < 120
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!user || !dog || busy || !valid) return
    setBusy(true); setError(''); setNotice('')
    try {
      const batch = writeBatch(db)
      batch.set(doc(collection(db, 'dogs', dog.id, 'weights')), { kg: value, at: serverTimestamp(), by: user.uid })
      batch.update(doc(db, 'dogs', dog.id), { weightKg: value })
      await batch.commit()
      setKg('')
      setNotice(`${value} kg 을 남겼어요. 하루 권장 열량도 이 체중으로 다시 계산돼요.`)
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  // 최근 12개, 오래된 것부터 왼쪽
  const recent = list ? list.slice(0, 12).reverse() : []
  const points = weightChart(recent.map(r => r.kg), W, H, PAD)
  return <AppLayout title={`${dog.name} 체중 기록`}>
    <div className="cols">
      <div className="stack">
        <Card>
          <form className="stack" onSubmit={save}><fieldset className="stack" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
            <Field label="체중 (kg)" hint="안고 잰 뒤 본인 몸무게를 빼세요"><input type="number" inputMode="decimal" required min="0.01" max="119.99" step="any" value={kg} onChange={e => setKg(e.target.value)} /></Field>
            <p className="muted small">남기면 「우리 강아지」의 체중도 이 값으로 바뀌고, 하루 권장 열량이 새로 계산돼요. 남긴 기록은 고치거나 지울 수 없어요.</p>
            <ErrorText message={error} />
            <p className="muted small" role="status">{notice}</p>
            <Button type="submit" block disabled={!valid}>{busy ? '남기는 중…' : '체중 남기기'}</Button>
          </fieldset></form>
        </Card>
        {points.length > 1 && <Card>
          <h2>최근 {points.length}번</h2>
          <svg className="weight-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`최근 체중 ${recent.map(r => `${r.kg} kg`).join(', ')}`}>
            <polyline className="weight-line" fill="none" points={points.map(p => `${p.x},${p.y}`).join(' ')} />
            {points.map((p, i) => <g key={i}>
              <circle className="weight-dot" cx={p.x} cy={p.y} r="4" />
              <text className="weight-num" x={p.x} y={i % 2 === 0 ? p.y - 10 : p.y + 20} textAnchor="middle">{p.kg}</text>
            </g>)}
          </svg>
          <p className="muted small">왼쪽이 오래된 기록이에요. 높이는 이 기록들 안에서만 비교한 거예요.</p>
        </Card>}
      </div>
      <Card>
        <h2>기록</h2>
        {!list ? !error && <Loading /> : list.length === 0
          ? <EmptyState title="아직 체중 기록이 없어요." />
          : <ul className="feed" aria-label="체중 기록 목록">{list.map(row => <li key={row.id}>
              <div className="feed-main"><b className="num">{row.kg} kg</b><span className="muted small num">{when(row)} · {names.get(row.by) ?? '…'}</span></div>
            </li>)}</ul>}
      </Card>
    </div>
    <LinkButton variant="secondary" to="/dogs">우리 강아지로</LinkButton>
  </AppLayout>
}
