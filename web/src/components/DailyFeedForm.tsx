// 「매일 자동 기록」 설정 (2026-10-27 기능 2차 A). dogs/{id}.dailyFeed 하나만 쓴다 — 데이터 모양은 그대로, 규칙 validDailyFeed 그대로.
// 서버(autoFeedTick)가 정한 시각에 그 끼니 기록을 넣는다. 자동 기록의 「누가 줬는지」는 정한 사람(setBy) — 그래서 저장하면 setBy 가 나로 바뀐다.
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { deleteField, doc, getDoc, updateDoc } from 'firebase/firestore'
import { DEFAULT_EVENING_HOUR, DEFAULT_MORNING_HOUR, type Dog, type Food, type FeedTime } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { useFoodSearch, type FoundFood } from '../lib/foodSearch'
import { withoutHidden } from '../lib/hiddenFoods'
import { useSavedFoods } from '../lib/savedFoods'
import { createUserNameLookup } from '../lib/userNames'
import { Button, ErrorText, Field, Loading } from './ui'

const HOURS = Array.from({ length: 24 }, (_, h) => h)

export default function DailyFeedForm({ dogId, current }: { dogId: string; current: Dog['dailyFeed'] }) {
  const { user } = useAuth()
  const { hiddenIds } = useSavedFoods()
  // 저장한 값을 화면에 바로 반영한다 (useDogs 는 개 문서를 실시간으로 보지 않는다)
  const [saved, setSaved] = useState(current)
  const [on, setOn] = useState(Boolean(current))
  const [selected, setSelected] = useState<FoundFood | null>(null)
  const [search, setSearch] = useState('')
  const [amount, setAmount] = useState(current ? String(current.amountG) : '')
  const [morning, setMorning] = useState(current ? current.times.includes('morning') : true)
  const [evening, setEvening] = useState(current ? current.times.includes('evening') : true)
  const [morningHour, setMorningHour] = useState(current?.morningHour ?? DEFAULT_MORNING_HOUR)
  const [eveningHour, setEveningHour] = useState(current?.eveningHour ?? DEFAULT_EVENING_HOUR)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // 적용 성공 뒤 버튼이 한 번 톡 — 모양만 (ui.css .btn-done)
  const [done, setDone] = useState(false)
  const [setByName, setSetByName] = useState('')
  const lookupName = useMemo(() => createUserNameLookup(), [user?.uid])
  const found = useFoodSearch(search)
  const shown = withoutHidden(found.results, hiddenIds, f => f.id)

  // 지금 설정된 제품 이름을 보여주려고 한 번 읽는다
  useEffect(() => {
    if (!current) return
    let active = true
    getDoc(doc(db, 'foods', current.foodId)).then(snap => {
      if (active && snap.exists()) setSelected({ ...snap.data() as Food, id: snap.id })
    }).catch(e => { if (active) setError(friendlyError(e)) })
    return () => { active = false }
  }, [current])
  useEffect(() => {
    if (!saved || !user || saved.setBy === user.uid) { setSetByName(''); return }
    let active = true
    lookupName(saved.setBy).then(name => { if (active) setSetByName(name) }).catch(() => { if (active) setSetByName('가족') })
    return () => { active = false }
  }, [saved, user, lookupName])

  const grams = Number(amount)
  const validAmount = amount.trim() !== '' && Number.isFinite(grams) && grams > 0 && grams <= 5000
  const times: FeedTime[] = [...(morning ? ['morning' as const] : []), ...(evening ? ['evening' as const] : [])]
  const ready = !on || (selected != null && validAmount && times.length > 0)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!user || busy) return
    if (!ready) { setError('제품 · 양(0보다 크고 5000 g 이하) · 끼니를 하나 이상 골라 주세요.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      if (!on) {
        if (saved) await updateDoc(doc(db, 'dogs', dogId), { dailyFeed: deleteField() })
        setSaved(undefined)
        setNotice('자동 기록을 껐어요.')
      } else {
        const next = { foodId: selected!.id, amountG: grams, times, morningHour, eveningHour, setBy: user.uid }
        await updateDoc(doc(db, 'dogs', dogId), { dailyFeed: next })
        setSaved(next)
        setNotice('자동 기록 설정을 적용했어요.')
      }
      setDone(true); window.setTimeout(() => setDone(false), 600)
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }

  const hourSelect = (label: string, value: number, onChange: (h: number) => void, disabled: boolean) =>
    <Field label={label}><select value={value} disabled={disabled} onChange={e => onChange(Number(e.target.value))}>{HOURS.map(h => <option key={h} value={h}>{h}시</option>)}</select></Field>

  return <form className="stack daily-form" onSubmit={save} aria-label="매일 자동 기록">
    <h2>매일 자동 기록</h2>
    <p className="muted small">정한 시각에 기록이 자동으로 들어가요.</p>
    <details className="more">
      <summary>안 준 날은요</summary>
      <p>안 준 날은 오늘 화면에서 「안 줬어요」를 눌러 주세요. 자동 기록은 정한 사람 이름으로 남아요.</p>
    </details>
    {setByName && <p className="muted small">지금 설정은 {setByName}님이 정했어요. 저장하면 내 이름으로 바뀌어요.</p>}
    <fieldset className="stack" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
      <label className="check"><input type="checkbox" checked={on} onChange={e => { setOn(e.target.checked); setNotice(''); setError('') }} />매일 자동 기록 켜기</label>
      {on && <>
        <Field label="자동 기록할 제품 검색" hint="이름 중 한 낱말을 2글자 이상 적어 주세요. 사람 음식은 고를 수 없어요">
          <input value={search} onChange={e => setSearch(e.target.value)} />
        </Field>
        {found.searching && <Loading />}
        <ErrorText message={found.error} />
        {shown.length > 0 && <div className={`pick food-search-results ${shown.length > 5 ? 'food-search-scroll' : ''}`} role="region" aria-label="자동 기록 제품 검색 결과" tabIndex={shown.length > 5 ? 0 : undefined}>{shown.map(food => <button type="button" aria-label={food.productName} aria-pressed={selected?.id === food.id} key={food.id} onClick={() => setSelected(food)}><span className="break">{food.productName}</span><small>{food.kind === 'feed' ? '사료' : '간식'}</small></button>)}</div>}
        {found.searched && shown.length === 0 && <p className="small">검색 결과가 없어요.</p>}
        {selected && <p className="break">자동 기록할 제품: <b>{selected.productName}</b></p>}
        <Field label="끼니마다 주는 양 (g)"><input type="number" inputMode="decimal" min="0.000001" max="5000" step="any" value={amount} onChange={e => setAmount(e.target.value)} /></Field>
        <div className="grid2">
          <div className="stack" style={{ gap: 8 }}>
            <label className="check"><input type="checkbox" checked={morning} onChange={e => setMorning(e.target.checked)} />아침</label>
            {hourSelect('아침 시각', morningHour, setMorningHour, !morning)}
          </div>
          <div className="stack" style={{ gap: 8 }}>
            <label className="check"><input type="checkbox" checked={evening} onChange={e => setEvening(e.target.checked)} />저녁</label>
            {hourSelect('저녁 시각', eveningHour, setEveningHour, !evening)}
          </div>
        </div>
      </>}
    </fieldset>
    <ErrorText message={error} />
    <p className="muted small" role="status">{notice}</p>
    <Button type="submit" block variant="secondary" className={done ? 'btn-done' : ''} disabled={busy || (!on && !saved)}>{busy ? '적용 중…' : '자동 기록 적용'}</Button>
  </form>
}
