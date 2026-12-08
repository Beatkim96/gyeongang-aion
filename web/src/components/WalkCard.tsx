// 오늘 산책 기록 (2026-10-28 기능 3차 3) — 오늘 화면 안. 분만 적고, 누가·언제는 저장할 때 정해진다.
// 🔴 숫자만: 「운동량 부족」「많이 걸었어요」 같은 말 없음. 권장 열량 계산에도 쓰지 않는다.
// 고치기(분만)·지우기는 남긴 본인만 (2026-11-25 — 체중 기록과 같은 모양). 가족에서 빠진 사람 것은 관리자도 지우기만 (2026-11-29 M2). 권장 열량과 상관없어서 개 정보는 안 건드린다.
import { useEffect, useState, type FormEvent } from 'react'
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import type { WalkRecord } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { canDeleteEntry } from '../lib/leftover'
import { seoulDayStart } from '../lib/today'
import { validWalkMinutes, WALK_MAX_MINUTES } from '../lib/walks'
import { Button, Card, ErrorText, Field } from './ui'

type Row = WalkRecord & { id: string; displayName: string }

export default function WalkCard({ dogId, date, lookupName, members = [] }: { dogId: string; date: string; lookupName: (uid: string) => Promise<string>; members?: readonly string[] }) {
  const { user } = useAuth()
  const [walks, setWalks] = useState<{ key: string; rows: Row[] } | null>(null)
  const [open, setOpen] = useState(false)
  const [minutes, setMinutes] = useState('')
  const [busy, setBusy] = useState(false)
  // 리스너 오류와 저장 오류를 따로 (2026-11-29 점검 B3-3 — 리스너가 방금 뜬 저장 오류를 지웠다)
  const [error, setError] = useState('')
  const [listenError, setListenError] = useState('')
  // 고치는 중인 기록 하나 · 처리 중인 기록 하나
  const [editId, setEditId] = useState<string | null>(null)
  const [editMinutes, setEditMinutes] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const key = `${dogId}|${date}`
  useEffect(() => {
    let active = true
    let revision = 0
    const q = query(collection(db, 'dogs', dogId, 'walks'), where('at', '>=', seoulDayStart(date)), orderBy('at', 'desc'))
    const unsubscribe = onSnapshot(q, async snap => {
      const current = ++revision
      try {
        const rows = await Promise.all(snap.docs.map(async d => {
          const walk = d.data() as WalkRecord
          return { ...walk, id: d.id, displayName: await lookupName(walk.by).catch(() => '가족') }
        }))
        if (active && current === revision) { setWalks({ key: `${dogId}|${date}`, rows }); setListenError('') }
      } catch (e) { if (active && current === revision) setListenError(friendlyError(e)) }
    }, e => { if (active) setListenError(friendlyError(e)) })
    return () => { active = false; unsubscribe() }
  }, [dogId, date, lookupName])
  const rows = walks?.key === key ? walks.rows : null
  const total = Math.round(rows?.reduce((sum, w) => sum + w.minutes, 0) ?? 0)
  const value = Number(minutes)
  const valid = minutes.trim() !== '' && validWalkMinutes(value)
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!user || busy || !valid) return
    setBusy(true); setError('')
    try {
      await addDoc(collection(db, 'dogs', dogId, 'walks'), { minutes: value, at: serverTimestamp(), by: user.uid })
      setMinutes(''); setOpen(false)
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  const editValue = Number(editMinutes)
  const editValid = editMinutes.trim() !== '' && validWalkMinutes(editValue)
  // 고치기 — 분만 바꾼다 (at·by 는 그대로)
  async function saveEdit(event: FormEvent, id: string) {
    event.preventDefault()
    if (!user || busyId || !editValid) return
    setBusyId(id); setError('')
    try {
      await updateDoc(doc(db, 'dogs', dogId, 'walks', id), { minutes: editValue })
      setEditId(null); setEditMinutes('')
    } catch (e) { setError(friendlyError(e)) } finally { setBusyId(null) }
  }
  // 지우기 — 되돌리기 없음
  async function remove(row: Row) {
    if (!user || busyId) return
    if (!window.confirm(`산책 ${Math.round(row.minutes)}분 기록을 지울까요? 지우면 되돌릴 수 없어요.`)) return
    setBusyId(row.id); setError('')
    try {
      await deleteDoc(doc(db, 'dogs', dogId, 'walks', row.id))
      if (editId === row.id) { setEditId(null); setEditMinutes('') }
    } catch (e) { setError(friendlyError(e)) } finally { setBusyId(null) }
  }
  const time = (row: Row) => row.at?.toDate ? row.at.toDate().toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }) : '시간 확인 중'
  return <Card>
    <div className="row" style={{ justifyContent: 'space-between' }}>
      <h2 className="num">{rows ? `오늘 산책 ${total}분` : '오늘 산책'}</h2>
      {!open && <Button variant="secondary" onClick={() => setOpen(true)}>산책 기록</Button>}
    </div>
    {open && <form className="stack" aria-label="산책 기록" onSubmit={save}><fieldset className="stack" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
      <Field label="산책 시간 (분)"><input type="number" inputMode="numeric" required min="1" max={WALK_MAX_MINUTES} step="any" value={minutes} onChange={e => setMinutes(e.target.value)} autoFocus /></Field>
      <p className="muted small">남긴 산책 기록은 남긴 사람만 고치거나 지울 수 있어요. 하루 권장 열량은 강아지 정보의 하루 산책 시간으로 계산해요.</p>
      <div className="row">
        <Button type="submit" disabled={!valid}>{busy ? '저장 중…' : '산책 저장'}</Button>
        <Button type="button" variant="secondary" onClick={() => { setOpen(false); setMinutes('') }}>닫기</Button>
      </div>
    </fieldset></form>}
    <ErrorText message={error || listenError} />
    {rows && rows.length > 0 && <ul className="feed" aria-label="오늘 산책 목록">{rows.map(row => <li key={row.id}>
      {editId === row.id
        ? <form className="stack" style={{ flex: 1 }} aria-label="산책 기록 고치기" onSubmit={e => saveEdit(e, row.id)}><fieldset className="stack" disabled={busyId !== null} style={{ border: 0, padding: 0, margin: 0 }}>
            <Field label="고칠 산책 시간 (분)"><input type="number" inputMode="numeric" required min="1" max={WALK_MAX_MINUTES} step="any" value={editMinutes} onChange={e => setEditMinutes(e.target.value)} autoFocus /></Field>
            <span className="muted small num">{time(row)} · {row.displayName}</span>
            <div className="row">
              <Button type="submit" disabled={!editValid}>{busyId === row.id ? '고치는 중…' : '고친 값 저장'}</Button>
              <Button type="button" variant="secondary" onClick={() => { setEditId(null); setEditMinutes('') }}>그만두기</Button>
            </div>
          </fieldset></form>
        : <>
          <div className="feed-main"><b className="num">{Math.round(row.minutes)}분</b><span className="muted small num">{time(row)} · {row.displayName}</span></div>
          {canDeleteEntry(row.by, user?.uid, members) && <div className="feed-side">
            {row.by === user?.uid && <Button variant="secondary" className="quiet-row-btn" aria-label={`산책 ${Math.round(row.minutes)}분 기록 고치기`} disabled={busyId !== null} onClick={() => { setEditId(row.id); setEditMinutes(String(row.minutes)) }}>고치기</Button>}
            <Button variant="secondary" className="quiet-row-btn" aria-label={`산책 ${Math.round(row.minutes)}분 기록 지우기`} disabled={busyId !== null} onClick={() => remove(row)}>{busyId === row.id ? '지우는 중…' : '지우기'}</Button>
          </div>}
        </>}
    </li>)}</ul>}
    {rows && rows.length === 0 && !open && <p className="muted small">오늘 산책 기록이 없어요.</p>}
  </Card>
}
