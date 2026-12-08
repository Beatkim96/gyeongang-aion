// 기록 잊었을 때 알림 (2026-11-16 인터뷰 근거 기능 3) — 그 강아지의 「알림」 화면(/dogs/:id/alerts, 2026-12-08 「내 정보」에서 옮김), 가족 알림 바로 아래.
// reminders/{uid}_{dogId} = { uid, dogId, hours, updatedAt } 하나만 쓴다 (규칙). 끄기 = 지우기. 기본은 꺼짐(문서 없음).
// 서버(reminderTick)가 정한 시각에, 그 앞 3시간 안에 기록이 없으면 이 사람 기기로만 보낸다. 🔴 문구는 사실만 — 받으라고 권하지 않는다.
import { useEffect, useRef, useState } from 'react'
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import type { Dog } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { currentPushState } from '../lib/push'
import { Button, Card, ErrorText } from './ui'

const HOURS = Array.from({ length: 24 }, (_, h) => h)
const MAX = 3

// startDogId: 홈의 「알람 켤까요?」에서 왔을 때(/dogs/<dogId>/alerts?open=1) — 그 강아지를 고르고, 꺼져 있으면 시각 고르기를 펼친 채로 보여 준다 (2026-11-25)
export default function ReminderCard({ dogs, startDogId }: { dogs: (Dog & { id: string })[]; startDogId?: string | null }) {
  const { user } = useAuth()
  const [dogId, setDogId] = useState(() => dogs.find(d => d.id === startDogId)?.id ?? dogs[0]?.id ?? '')
  const startPending = useRef(Boolean(startDogId && dogs.some(d => d.id === startDogId)))
  const box = useRef<HTMLDivElement>(null)
  const dog = dogs.find(d => d.id === dogId) ?? dogs[0]
  // saved: null = 꺼짐 · undefined = 읽는 중
  const [saved, setSaved] = useState<number[] | null | undefined>(undefined)
  const [hours, setHours] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // 꺼져 있으면 버튼 하나만 (11/16 진기: 기존 화면 비율을 깨지 않게). 누르면 시각 고르기가 펼쳐진다
  const [open, setOpen] = useState(false)
  const id = user && dog ? `${user.uid}_${dog.id}` : ''

  useEffect(() => {
    if (!id || !dog) return
    let active = true
    setSaved(undefined); setNotice(''); setError(''); setOpen(false)
    getDoc(doc(db, 'reminders', id)).then(snap => {
      if (!active) return
      const h = snap.exists() && Array.isArray(snap.data().hours) ? (snap.data().hours as number[]) : null
      setSaved(h)
      // 처음이면 자동 급여 시각이나 저녁 7시를 기본으로 보여 준다 (아직 저장 전)
      const feed = dog.dailyFeed
      setHours(h ?? (feed ? feed.times.map(t => t === 'morning' ? feed.morningHour : feed.eveningHour) : [19]))
      // 처음 한 번만 — 펼치고 이 카드로 내려간다. 다른 강아지를 누르면 예전처럼 접힌다
      if (startPending.current && dog.id === startDogId) {
        startPending.current = false
        if (h === null) setOpen(true)
        window.requestAnimationFrame(() => box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
      }
    }).catch(e => { if (active) { setSaved(null); setError(friendlyError(e)) } })
    return () => { active = false }
  }, [id])

  if (!user || !dog) return null
  const pushOn = currentPushState(user.uid) === 'on'
  const sorted = [...new Set(hours)].sort((a, b) => a - b)

  async function save() {
    if (!user || !dog || busy || sorted.length === 0) return
    setBusy(true); setError(''); setNotice('')
    try {
      await setDoc(doc(db, 'reminders', id), { uid: user.uid, dogId: dog.id, hours: sorted, updatedAt: serverTimestamp() })
      setSaved(sorted); setHours(sorted)
      setNotice('저장했어요.')
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  async function turnOff() {
    if (busy || saved == null) return
    setBusy(true); setError(''); setNotice('')
    try { await deleteDoc(doc(db, 'reminders', id)); setSaved(null); setOpen(true); setNotice('기록 알림을 껐어요.') }
    catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }

  return <Card>
    <div ref={box} className="stack reminder-card" style={{ gap: 8 }} role="group" aria-label="기록 알림">
      <h2>기록 알림</h2>
      <p className="muted small">정한 시각에, 그 앞 3시간 동안 {dog.name}의 기록이 없으면 이 폰으로 한 번 알려 줘요.</p>
      {dogs.length > 1 && <div className="row" aria-label="강아지 선택">{dogs.map(d => <Button key={d.id} variant={d.id === dog.id ? 'primary' : 'secondary'} aria-pressed={d.id === dog.id} onClick={() => setDogId(d.id)}>{d.name}</Button>)}</div>}
      {saved === null && !open && <Button block variant="secondary" onClick={() => setOpen(true)}>기록 알림 설정</Button>}
      {saved !== undefined && (saved !== null || open) && <>
        {dog.dailyFeed && <p className="small muted">자동 급여가 켜져 있어서, 자동 기록이 들어가는 시각에는 알림을 보내지 않아요.</p>}
        {!pushOn && <p className="small">알림이 오려면 위 「가족 알림」에서 이 폰의 알림을 먼저 켜 주세요.</p>}
        <div className="reminder-hours">
          {hours.map((h, i) => <label key={i} className="reminder-hour">
            <span className="sr-only">알림 시각 {i + 1}</span>
            <select value={h} disabled={busy} onChange={e => setHours(hours.map((x, j) => j === i ? Number(e.target.value) : x))}>{HOURS.map(x => <option key={x} value={x}>{x}시</option>)}</select>
            {hours.length > 1 && <button type="button" className="link-btn" disabled={busy} onClick={() => setHours(hours.filter((_, j) => j !== i))} aria-label={`${h}시 빼기`}>빼기</button>}
          </label>)}
          {hours.length < MAX && <button type="button" className="link-btn" disabled={busy} onClick={() => setHours([...hours, 12])}>시각 추가</button>}
        </div>
        <p className="muted small" role="status">{saved == null ? notice || '지금은 꺼져 있어요.' : `지금 ${saved.map(h => `${h}시`).join(' · ')}에 확인하고 있어요.${notice && ` ${notice}`}`}</p>
        <Button block variant="secondary" disabled={busy || sorted.length === 0} onClick={save}>{busy ? '저장 중…' : saved == null ? '기록 알림 켜기' : '시각 저장'}</Button>
        {saved != null && <button type="button" className="link-btn" disabled={busy} onClick={turnOff}>기록 알림 끄기</button>}
      </>}
      <ErrorText message={error} />
    </div>
  </Card>
}
