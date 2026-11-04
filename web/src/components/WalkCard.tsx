// 오늘 산책 기록 (2026-10-28 기능 3차 3) — 오늘 화면 안. 분만 적고, 누가·언제는 저장할 때 정해진다.
// 🔴 숫자만: 「운동량 부족」「많이 걸었어요」 같은 말 없음. 권장 열량 계산에도 쓰지 않는다.
// 기록은 고치거나 지우지 않는다 (규칙 — 체중 기록과 같은 모양).
import { useEffect, useState, type FormEvent } from 'react'
import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp, where } from 'firebase/firestore'
import type { WalkRecord } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { seoulDayStart } from '../lib/today'
import { validWalkMinutes, WALK_MAX_MINUTES } from '../lib/walks'
import { Button, Card, ErrorText, Field } from './ui'

type Row = WalkRecord & { id: string; displayName: string }

export default function WalkCard({ dogId, date, lookupName }: { dogId: string; date: string; lookupName: (uid: string) => Promise<string> }) {
  const { user } = useAuth()
  const [walks, setWalks] = useState<{ key: string; rows: Row[] } | null>(null)
  const [open, setOpen] = useState(false)
  const [minutes, setMinutes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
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
        if (active && current === revision) { setWalks({ key: `${dogId}|${date}`, rows }); setError('') }
      } catch (e) { if (active && current === revision) setError(friendlyError(e)) }
    }, e => { if (active) setError(friendlyError(e)) })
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
  const time = (row: Row) => row.at?.toDate ? row.at.toDate().toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }) : '시간 확인 중'
  return <Card>
    <div className="row" style={{ justifyContent: 'space-between' }}>
      <h2 className="num">{rows ? `오늘 산책 ${total}분` : '오늘 산책'}</h2>
      {!open && <Button variant="secondary" onClick={() => setOpen(true)}>산책 기록</Button>}
    </div>
    {open && <form className="stack" aria-label="산책 기록" onSubmit={save}><fieldset className="stack" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
      <Field label="산책 시간 (분)"><input type="number" inputMode="numeric" required min="1" max={WALK_MAX_MINUTES} step="any" value={minutes} onChange={e => setMinutes(e.target.value)} autoFocus /></Field>
      <p className="muted small">남긴 산책 기록은 고치거나 지울 수 없어요. 하루 권장 열량은 「우리 강아지」의 하루 산책 시간으로 계산해요.</p>
      <div className="row">
        <Button type="submit" disabled={!valid}>{busy ? '저장 중…' : '산책 저장'}</Button>
        <Button type="button" variant="secondary" onClick={() => { setOpen(false); setMinutes('') }}>닫기</Button>
      </div>
    </fieldset></form>}
    <ErrorText message={error} />
    {rows && rows.length > 0 && <ul className="feed" aria-label="오늘 산책 목록">{rows.map(row => <li key={row.id}>
      <div className="feed-main"><b className="num">{Math.round(row.minutes)}분</b><span className="muted small num">{time(row)} · {row.displayName}</span></div>
    </li>)}</ul>}
    {rows && rows.length === 0 && !open && <p className="muted small">오늘 산책 기록이 없어요.</p>}
  </Card>
}
