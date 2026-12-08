// 체중 기록·추이 (2026-10-27 기능 2차 C) — /dogs/:dogId/weight.
// 남기면 dogs/{id}.weightKg 도 같은 값으로 바꾼다 (한 번에) → 하루 권장 열량이 새 체중으로 계산된다.
// 🔴 숫자만: 늘었다·줄었다를 좋다·나쁘다로 말하지 않고, 구간·색으로도 나누지 않는다.
// 고치기·지우기는 남긴 본인만 (2026-11-25). 가장 최근 기록을 바꾸면 dogs.weightKg 도 새 최근 값으로 (한 번에) — 남은 기록이 없으면 그대로 둔다.
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, writeBatch } from 'firebase/firestore'
import type { WeightRecord } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import { canDeleteEntry } from '../lib/leftover'
import { friendlyError } from '../lib/errors'
import { createUserNameLookup } from '../lib/userNames'
import { dogKgAfter, validWeightKg } from '../lib/weights'
import { weightChart } from '../lib/weightChart'
import HoldWeigh from '../components/HoldWeigh'
import AppLayout from '../components/AppLayout'
import dogScale from '../assets/3d/dog_scale.webp'
import { Button, Card, EmptyState, ErrorText, Field, LinkButton, Loading } from '../components/ui'

type Row = WeightRecord & { id: string }
const W = 360, H = 170, PAD = 28
const when = (row: Row) => row.at?.toDate
  ? row.at.toDate().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  : '방금'

export default function WeightPage() {
  const { dogId } = useParams()
  const { user } = useAuth()
  const { dogs, loading, stalled, offline, offlineBanner, error: dogsError } = useDogs()
  const dog = dogs.find(item => item.id === dogId)
  const [rows, setRows] = useState<{ dogId: string; list: Row[] } | null>(null)
  const [names, setNames] = useState<Map<string, string>>(new Map())
  const [kg, setKg] = useState('')
  const [busy, setBusy] = useState(false)
  // 리스너 오류와 저장 오류를 따로 (2026-11-29 점검 B3-3 — 리스너가 방금 뜬 저장 오류를 지웠다)
  const [error, setError] = useState('')
  const [listenError, setListenError] = useState('')
  const [notice, setNotice] = useState('')
  // 저장 성공 뒤 버튼이 한 번 톡 — 모양만 (ui.css .btn-done)
  const [done, setDone] = useState(false)
  // 고치는 중인 기록 하나 · 처리 중인 기록 하나
  const [editId, setEditId] = useState<string | null>(null)
  const [editKg, setEditKg] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const lookupName = useMemo(() => createUserNameLookup(), [user?.uid])
  const ownDogId = dog?.id
  useEffect(() => {
    if (!ownDogId) return
    return onSnapshot(query(collection(db, 'dogs', ownDogId, 'weights'), orderBy('at', 'desc'), limit(100)), snap => {
      setRows({ dogId: ownDogId, list: snap.docs.map(d => ({ ...d.data() as WeightRecord, id: d.id })) })
      setListenError('')
    }, e => setListenError(friendlyError(e)))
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

  if (loading) return <AppLayout title="체중 기록"><Loading slow={stalled} /></AppLayout>
  if (dogsError) return <AppLayout title="체중 기록"><ErrorText message={dogsError} /></AppLayout>
  if (!dog && offline) return <AppLayout title="체중 기록" offline><Card><p className="muted">이 기기에 저장된 강아지 정보가 아직 없어요. 연결되면 바로 불러와요.</p></Card></AppLayout>
  if (!dog) return <AppLayout title="체중 기록">
    <Card><h2>강아지를 찾을 수 없어요</h2><p><Link className="link" to="/dogs">건강으로 가기</Link></p></Card>
  </AppLayout>

  const value = Number(kg)
  const valid = kg.trim() !== '' && validWeightKg(value)
  const editValue = Number(editKg)
  const editValid = editKg.trim() !== '' && validWeightKg(editValue)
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
      setDone(true); window.setTimeout(() => setDone(false), 600)
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  // 고치기 — kg 만 바꾼다 (at·by 는 그대로). 최근 기록이면 개 체중도 같이
  async function saveEdit(event: FormEvent, row: Row) {
    event.preventDefault()
    if (!user || !dog || !list || busyId || !editValid) return
    setBusyId(row.id); setError(''); setNotice('')
    try {
      const batch = writeBatch(db)
      batch.update(doc(db, 'dogs', dog.id, 'weights', row.id), { kg: editValue })
      const next = dogKgAfter(list, row.id, editValue)
      if (next != null) batch.update(doc(db, 'dogs', dog.id), { weightKg: next })
      await batch.commit()
      setEditId(null); setEditKg('')
      setNotice(next != null ? `${editValue} kg 으로 고쳤어요. 하루 권장 열량도 이 체중으로 다시 계산돼요.` : `${editValue} kg 으로 고쳤어요.`)
    } catch (e) { setError(friendlyError(e)) } finally { setBusyId(null) }
  }
  // 지우기 — 되돌리기 없음. 최근 기록이면 개 체중은 그다음 기록 값으로
  async function remove(row: Row) {
    if (!user || !dog || !list || busyId) return
    if (!window.confirm(`${row.kg} kg 기록을 지울까요? 지우면 되돌릴 수 없어요.`)) return
    setBusyId(row.id); setError(''); setNotice('')
    try {
      const batch = writeBatch(db)
      batch.delete(doc(db, 'dogs', dog.id, 'weights', row.id))
      const next = dogKgAfter(list, row.id, null)
      if (next != null) batch.update(doc(db, 'dogs', dog.id), { weightKg: next })
      await batch.commit()
      if (editId === row.id) { setEditId(null); setEditKg('') }
      setNotice(next != null ? `기록을 지웠어요. 체중은 그 전 기록 ${next} kg 으로 돌아갔어요.` : '기록을 지웠어요.')
    } catch (e) { setError(friendlyError(e)) } finally { setBusyId(null) }
  }
  // 최근 12개, 오래된 것부터 왼쪽
  const recent = list ? list.slice(0, 12).reverse() : []
  const points = weightChart(recent.map(r => r.kg), W, H, PAD)
  return <AppLayout title={`${dog.name} 체중 기록`} pet={dogScale} offline={offlineBanner}>
    <p className="muted small lead">남기면 하루 권장 열량도 이 체중으로 다시 계산돼요.</p>
    <div className="cols">
      <div className="stack">
        <Card>
          <form className="stack" onSubmit={save}><fieldset className="stack amount" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
            <Field label="체중 (kg)"><input type="number" inputMode="decimal" required min="0.01" max="119.99" step="any" value={kg} onChange={e => setKg(e.target.value)} /></Field>
            <HoldWeigh onUse={v => setKg(String(v))} />
            <details className="more">
              <summary>남기면 어떻게 되나요</summary>
              <p>남기면 강아지 정보의 체중도 이 값으로 바뀌고, 하루 권장 열량이 새로 계산돼요. 남긴 기록은 남긴 사람만 고치거나 지울 수 있어요. 가장 최근 기록을 바꾸면 「건강」에 보이는 체중도 같이 바뀌어요.</p>
            </details>
            <ErrorText message={error || listenError} />
            <p className="muted small" role="status">{notice}</p>
            {!valid && !busy && <p className="muted small" style={{ margin: 0 }}>체중을 입력하면 남길 수 있어요</p>}
            <Button type="submit" block className={done ? 'btn-done' : ''} disabled={!valid}>{busy ? '남기는 중…' : '체중 남기기'}</Button>
          </fieldset></form>
        </Card>
        {points.length > 1 && <Card className="stat-card">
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
      <Card className="stat-card">
        <h2>기록</h2>
        {!list ? !error && <Loading /> : list.length === 0
          ? <EmptyState title="아직 체중 기록이 없어요." />
          : <ul className="feed" aria-label="체중 기록 목록">{list.map(row => <li key={row.id}>
              {editId === row.id
                ? <form className="stack" style={{ flex: 1 }} aria-label="체중 기록 고치기" onSubmit={e => saveEdit(e, row)}><fieldset className="stack" disabled={busyId !== null} style={{ border: 0, padding: 0, margin: 0 }}>
                    <Field label="고칠 체중 (kg)"><input type="number" inputMode="decimal" required min="0.01" max="119.99" step="any" value={editKg} onChange={e => setEditKg(e.target.value)} autoFocus /></Field>
                    <span className="muted small num">{when(row)} · {names.get(row.by) ?? '…'}</span>
                    <div className="row">
                      <Button type="submit" disabled={!editValid}>{busyId === row.id ? '고치는 중…' : '고친 값 저장'}</Button>
                      <Button type="button" variant="secondary" onClick={() => { setEditId(null); setEditKg('') }}>그만두기</Button>
                    </div>
                  </fieldset></form>
                : <>
                  <div className="feed-main"><b className="num weight-big">{row.kg} kg</b><span className="muted small num">{when(row)} · {names.get(row.by) ?? '…'}</span></div>
                  {canDeleteEntry(row.by, user?.uid, dog.members) && <div className="feed-side">
                    {row.by === user?.uid && <Button variant="secondary" className="quiet-row-btn" aria-label={`${row.kg} kg 기록 고치기`} disabled={busyId !== null} onClick={() => { setEditId(row.id); setEditKg(String(row.kg)); setNotice('') }}>고치기</Button>}
                    <Button variant="secondary" className="quiet-row-btn" aria-label={`${row.kg} kg 기록 지우기`} disabled={busyId !== null} onClick={() => remove(row)}>{busyId === row.id ? '지우는 중…' : '지우기'}</Button>
                  </div>}
                </>}
            </li>)}</ul>}
      </Card>
    </div>
    {/* 12/5: 건강은 한 번에 한 마리 — 이 강아지를 들고 돌아간다 */}
    <LinkButton variant="secondary" to={`/dogs?dog=${encodeURIComponent(dog.id)}`}>건강으로</LinkButton>
  </AppLayout>
}
