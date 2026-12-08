// 전화 전에 메모 만들기 (A5-1 · 2026-11-27) — 증상 정보(/symptoms)·건강 정보(/health#hospitals)의 「동물병원 예약」 버튼 줄 바로 아래에서 펼친다.
// 템플릿(shared/booking.ts)으로 「전화할 때 읽을 메모」를 만들고 복사만 한다. 🔴 AI 아님 · 저장 안 함(처리방침 변경 없음).
// 🔴 판정·추정 없음 — 보호자가 고른 「본 모습」과 직접 적은 글만 그대로 나열한다. 자유 진단 입력칸 없음.
// 펼쳤을 때만 강아지 목록을 읽는다 (로그인 안 한 방문자에겐 Firestore 를 안 건드리고, 이름·견종은 직접 적는다)
import { useEffect, useMemo, useState } from 'react'
import {
  BOOKING_REASONS, bookingMemoText, cleanBookingMemo, HOSPITAL_BOOKING_SEARCH, HOSPITAL_SEARCH, MEMO_LIMITS, OBSERVED_CHOICES, WANT_TIMES,
} from '@shared'
import type { BookingMemo as Memo, BookingReason, WantTime } from '@shared'
import { useAuth } from '../lib/auth'
import { useDogs, type OwnedDog } from '../lib/dogs'

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const

export default function BookingMemo() {
  const [open, setOpen] = useState(false)
  return <div className="booking-memo stack" style={{ gap: 8 }}>
    <button type="button" className="btn btn-secondary" aria-expanded={open} aria-controls="booking-memo-panel" onClick={() => setOpen(o => !o)}>
      {open ? '메모 닫기' : '전화 전에 메모 만들기'}
    </button>
    {open && <MemoPanel />}
  </div>
}

/** 메모 입력칸 묶음. AI 전화 실험실(/lab/call)도 같은 칸으로 예약 요청을 만든다 (onMemoChange) */
export function MemoPanel({ onMemoChange }: { onMemoChange?: (memo: Memo | null) => void }) {
  const { user } = useAuth()
  return user ? <WithDogs onMemoChange={onMemoChange} /> : <MemoForm dogs={[]} onMemoChange={onMemoChange} />
}

function WithDogs({ onMemoChange }: { onMemoChange?: (memo: Memo | null) => void }) {
  const { dogs } = useDogs()
  return <MemoForm dogs={dogs} onMemoChange={onMemoChange} />
}

function MemoForm({ dogs, onMemoChange }: { dogs: OwnedDog[]; onMemoChange?: (memo: Memo | null) => void }) {
  const [dogId, setDogId] = useState('')
  const [dogName, setDogName] = useState('')
  const [breed, setBreed] = useState('')
  const [reason, setReason] = useState<BookingReason>('symptom')
  const [observedIds, setObservedIds] = useState<string[]>([])
  const [since, setSince] = useState('')
  const [observed, setObserved] = useState('')
  const [wantDate, setWantDate] = useState('')
  const [wantTime, setWantTime] = useState<WantTime>('any')
  const [extraNote, setExtraNote] = useState('')
  const [copied, setCopied] = useState('')

  const dog = dogs.find(d => d.id === dogId)
  const memo = useMemo(() => cleanBookingMemo({
    dogName: dog ? dog.name : dogName,
    breed: dog ? dog.breed : breed,
    birthYm: dog?.birthYm,
    weightKg: dog?.weightKg,
    reason, observedIds: reason === 'symptom' ? observedIds : [], since, observed, wantDate, wantTime, extraNote,
  }), [dog, dogName, breed, reason, observedIds, since, observed, wantDate, wantTime, extraNote])
  const text = memo ? bookingMemoText(memo) : ''
  useEffect(() => { onMemoChange?.(memo) }, [memo, onMemoChange])

  const toggle = (id: string) => setObservedIds(ids => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied('메모를 복사했어요.') } catch { setCopied('복사가 안 돼요. 메모를 길게 눌러 복사해 주세요.') }
  }

  return <section id="booking-memo-panel" className="symptom-card stack" style={{ gap: 12 }} aria-label="전화 전에 메모 만들기">
    <p className="muted small">고르고 적은 것만 메모에 들어가요. 저장하지 않아요 — 화면을 닫으면 사라져요.</p>
    {dogs.length > 0 && <label className="field">강아지
      <select value={dogId} onChange={e => setDogId(e.target.value)}>
        <option value="">직접 적기</option>
        {dogs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
      {dog && <span className="field-hint">이름 · 견종 · 나이 · 체중을 강아지 정보에서 가져와요.</span>}
    </label>}
    {!dog && <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      <label className="field" style={{ flex: '1 1 140px' }}>이름
        <input value={dogName} maxLength={MEMO_LIMITS.dogName} onChange={e => setDogName(e.target.value)} placeholder="예: 콩이" />
      </label>
      <label className="field" style={{ flex: '1 1 140px' }}>견종 (선택)
        <input value={breed} maxLength={MEMO_LIMITS.breed} onChange={e => setBreed(e.target.value)} placeholder="예: 말티즈" />
      </label>
    </div>}

    <fieldset className="stack" style={{ gap: 6, border: 0, padding: 0, margin: 0 }}>
      <legend className="field">무엇으로 전화하나요</legend>
      <div className="chips">{BOOKING_REASONS.map(r => <button key={r.id} type="button" aria-pressed={reason === r.id} onClick={() => setReason(r.id)}>{r.label}</button>)}</div>
    </fieldset>

    {reason === 'symptom' && <fieldset className="stack" style={{ gap: 6, border: 0, padding: 0, margin: 0 }}>
      <legend className="field">보인 모습 (여러 개 골라도 돼요)</legend>
      <div className="chips">{OBSERVED_CHOICES.map(c => <button key={c.id} type="button" aria-pressed={observedIds.includes(c.id)} onClick={() => toggle(c.id)}>{c.label}</button>)}</div>
    </fieldset>}

    <label className="field">언제부터 (선택)
      <input value={since} maxLength={MEMO_LIMITS.since} onChange={e => setSince(e.target.value)} placeholder="예: 어제 저녁부터" />
    </label>
    <label className="field">보호자가 본 것 (선택)
      <textarea value={observed} maxLength={MEMO_LIMITS.observed} onChange={e => setObserved(e.target.value)} placeholder="본 그대로 적어 주세요. 예: 아침에 두 번 토했어요" />
      <span className="field-hint">{observed.length}/{MEMO_LIMITS.observed}자</span>
    </label>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      <label className="field" style={{ flex: '1 1 140px' }}>원하는 날 (선택)
        <input type="date" value={wantDate} onChange={e => setWantDate(e.target.value)} />
      </label>
      <label className="field" style={{ flex: '1 1 140px' }}>시간대
        <select value={wantTime} onChange={e => setWantTime(e.target.value as WantTime)}>
          {WANT_TIMES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </label>
    </div>
    <label className="field">병원에 물어볼 것 (선택)
      <input value={extraNote} maxLength={MEMO_LIMITS.extraNote} onChange={e => setExtraNote(e.target.value)} placeholder="예: 주차가 되는지" />
    </label>

    <h3>전화할 때 읽을 메모</h3>
    {memo
      ? <pre className="booking-memo-text" aria-label="전화할 때 읽을 메모">{text}</pre>
      : <p className="muted small">강아지 이름을 적거나 고르면 메모가 만들어져요.</p>}
    <div className="row hospital-btns" role="group" aria-label="메모 다음에">
      <button type="button" className="btn btn-primary" disabled={!memo} onClick={copy}>메모 복사</button>
      <a className="btn btn-secondary" href={HOSPITAL_SEARCH[0].url} {...ext}>{HOSPITAL_SEARCH[0].label}</a>
      <a className="btn btn-secondary" href={HOSPITAL_BOOKING_SEARCH.url} {...ext}>{HOSPITAL_BOOKING_SEARCH.label}</a>
    </div>
    {copied && <p className="small" role="status">{copied}</p>}
    <p className="muted small">메모는 보호자가 고르고 적은 내용을 옮긴 것이에요. 견강하게는 진단하지 않아요 — 진단과 치료는 수의사에게 받으세요.</p>
  </section>
}
