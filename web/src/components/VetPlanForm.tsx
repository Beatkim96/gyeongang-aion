// 「병원에서 받은 양」 (2026-11-16 인터뷰 근거 기능 1) — dogs/{id}.vetPlan 하나만 쓴다 (규칙 validVetPlan).
// 적어 두면 홈·이번 주의 기준이 권장 열량 대신 이 양의 열량으로 바뀐다 (진기 결정). 🔴 판정 없음: 무엇을 얼마나 주라는 말은 쓰지 않는다.
import { useEffect, useState, type FormEvent } from 'react'
import { deleteField, doc, getDoc, updateDoc } from 'firebase/firestore'
import { vetPlanKcal } from '@shared/nutrition'
import type { Dog, Food } from '@shared/types'
import { db } from '../firebase'
import { friendlyError } from '../lib/errors'
import { useFoodSearch, type FoundFood } from '../lib/foodSearch'
import { withoutHidden } from '../lib/hiddenFoods'
import { useSavedFoods } from '../lib/savedFoods'
import { Button, ErrorText, Field, Loading } from './ui'

export default function VetPlanForm({ dogId, current }: { dogId: string; current: Dog['vetPlan'] }) {
  const { hiddenIds } = useSavedFoods()
  const [saved, setSaved] = useState(current)
  // 안 쓰는 사람에게는 체크 한 줄만 (11/16 진기: 기존 화면 비율을 깨지 않게 — 옆 「매일 자동 기록」과 같은 모양).
  // 홈의 「병원에서 받은 양 적기」(#vet-plan) 로 왔으면 펼쳐서 시작
  const [open, setOpen] = useState(() => Boolean(current) || window.location.hash === '#vet-plan')
  const [selected, setSelected] = useState<FoundFood | null>(null)
  const [search, setSearch] = useState('')
  const [amount, setAmount] = useState(current ? String(current.amountG) : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [done, setDone] = useState(false)
  const found = useFoodSearch(search)
  // 병원 양은 사료 기준 — 간식·사람 음식은 고를 수 없다
  const shown = withoutHidden(found.results, hiddenIds, f => f.id).filter(f => f.kind === 'feed')

  useEffect(() => {
    if (!current) return
    let active = true
    getDoc(doc(db, 'foods', current.foodId)).then(snap => {
      if (active && snap.exists()) setSelected({ ...snap.data() as Food, id: snap.id })
    }).catch(e => { if (active) setError(friendlyError(e)) })
    return () => { active = false }
  }, [current])

  const grams = Number(amount)
  const validAmount = amount.trim() !== '' && Number.isFinite(grams) && grams > 0 && grams <= 5000
  const kcal = selected && validAmount ? vetPlanKcal(grams, selected) : null

  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!selected || !validAmount) { setError('사료와 하루 양(0보다 크고 5000 g 이하)을 적어 주세요.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const next = { foodId: selected.id, amountG: grams }
      await updateDoc(doc(db, 'dogs', dogId), { vetPlan: next })
      setSaved(next)
      setNotice(kcal != null ? `적용했어요. 오늘 화면의 기준이 하루 ${kcal} kcal 로 바뀌어요.` : '적용했어요. 이 사료는 열량을 몰라서 오늘 화면은 권장 열량을 그대로 써요.')
      setDone(true); window.setTimeout(() => setDone(false), 600)
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  async function clear() {
    if (busy || !saved) return
    setBusy(true); setError(''); setNotice('')
    try {
      await updateDoc(doc(db, 'dogs', dogId), { vetPlan: deleteField() })
      setSaved(undefined); setSelected(null); setAmount(''); setSearch(''); setOpen(false)
      setNotice('지웠어요. 오늘 화면은 다시 권장 열량을 기준으로 해요.')
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }

  return <form className="stack vet-form" onSubmit={save} aria-label="병원에서 받은 양" id="vet-plan">
    <h2>병원에서 받은 양</h2>
    <p className="muted small">적어 두면 오늘 화면의 기준이 권장 열량 대신 이 양의 열량으로 바뀌어요.</p>
    <fieldset className="stack" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
      <label className="check"><input type="checkbox" checked={open} disabled={Boolean(saved)} onChange={e => { setOpen(e.target.checked); setNotice(''); setError('') }} />병원에서 받은 하루 양이 있어요</label>
      {open && <>
      <Field label="사료 검색" hint="이름 중 한 낱말을 2글자 이상 적어 주세요. 사료만 고를 수 있어요">
        <input value={search} onChange={e => setSearch(e.target.value)} />
      </Field>
      {found.searching && <Loading />}
      <ErrorText message={found.error} />
      {shown.length > 0 && <div className={`pick food-search-results ${shown.length > 5 ? 'food-search-scroll' : ''}`} role="region" aria-label="병원 양 사료 검색 결과" tabIndex={shown.length > 5 ? 0 : undefined}>{shown.map(food => <button type="button" aria-label={food.productName} aria-pressed={selected?.id === food.id} key={food.id} onClick={() => setSelected(food)}><span className="break">{food.productName}</span><small>사료</small></button>)}</div>}
      {found.searched && shown.length === 0 && <p className="small">검색 결과가 없어요.</p>}
      {selected && <p className="break">고른 사료: <b>{selected.productName}</b></p>}
      <Field label="하루 양 (g)" hint="하루에 주는 양을 모두 더한 값이에요. 끼니마다 받았으면 더해서 적어 주세요"><input type="number" inputMode="decimal" min="0.000001" max="5000" step="any" value={amount} onChange={e => setAmount(e.target.value)} /></Field>
      {selected && validAmount && <p className="num small" role="status">{kcal != null ? <>하루 <b>{kcal} kcal</b>{selected.kcalPerKg == null && ' (추정)'}</> : '이 사료는 열량을 몰라서 기준으로 쓸 수 없어요'}</p>}
      </>}
    </fieldset>
    <ErrorText message={error} />
    <p className="muted small" role="status">{notice}</p>
    {open && <Button type="submit" block variant="secondary" className={done ? 'btn-done' : ''} disabled={busy || !selected || !validAmount}>{busy ? '적용 중…' : '병원 양 적용'}</Button>}
    {saved && <button type="button" className="link-btn" onClick={clear} disabled={busy}>병원 양 지우기</button>}
  </form>
}
