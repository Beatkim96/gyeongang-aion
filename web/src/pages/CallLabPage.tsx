// AI 전화 실험실 (A5-2 · 2026-11-27) — /lab/call. 🔴 운영자(허용 uid) 전용 테스트 화면. 메뉴·링크 없음.
// 서버(callLabAccess)가 허용하지 않으면 로그인 여부와 상관없이 「없는 화면」(NotFoundPage)을 그대로 보인다 — 화면이 있다는 것도 안 드러나게.
// 실제 전화는 안 건다. 글자로만: 예약 문의 메모 → AI 상담원의 한 마디 ↔ 병원 직원(진기가 직접 입력 / AI 시뮬레이터 프리셋).
// 설계 docs/superpowers/specs/2026-11-27-a5-booking-design.md
import { useCallback, useEffect, useRef, useState } from 'react'
import type { BookingMemo } from '@shared'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import {
  BOOKING_STATUS_LABELS, callLabAccess, callLabTurn, deleteSession, listMySessions, PRESET_LABELS, shouldStop,
  type LabBooking, type LabMode, type LabSession, type LabTurn, type SimPreset,
} from '../lib/callLab'
import { MemoPanel } from '../components/BookingMemo'
import DocPage from '../components/DocPage'
import PageLoading from '../components/PageLoading'
import NotFoundPage from './NotFoundPage'

export default function CallLabPage() {
  const { user, loading } = useAuth()
  const [access, setAccess] = useState<'checking' | 'yes' | 'no'>('checking')
  useEffect(() => {
    if (loading || !user) return
    let active = true
    callLabAccess().then(r => { if (active) setAccess(r.data.allowed ? 'yes' : 'no') }, () => { if (active) setAccess('no') })
    return () => { active = false }
  }, [user, loading])
  if (loading) return <PageLoading />
  if (!user || access === 'no') return <NotFoundPage /> // 로그인 안 했으면 로그인 화면으로도 안 보낸다
  if (access === 'checking') return <PageLoading />
  return <Lab uid={user.uid} />
}

const SIM_STEP_LIMIT = 12 // 「자동으로 이어 가기」 한 번에 최대 마디 수 (비용 — 하루 상한과 별개로 한 번 누름당)

function Lab({ uid }: { uid: string }) {
  const [memo, setMemo] = useState<BookingMemo | null>(null)
  const [mode, setMode] = useState<LabMode>('manual')
  const [preset, setPreset] = useState<SimPreset>('kind')
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [turns, setTurns] = useState<LabTurn[]>([])
  const [booking, setBooking] = useState<LabBooking | null>(null)
  const [staffText, setStaffText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [flags, setFlags] = useState<Record<number, string[]>>({})
  const [ended, setEnded] = useState(false)
  const [sessions, setSessions] = useState<LabSession[]>([])
  const stopRef = useRef(false)
  const onMemoChange = useCallback((m: BookingMemo | null) => setMemo(m), [])

  const refresh = useCallback(() => { listMySessions(uid).then(setSessions, e => setError(friendlyError(e))) }, [uid])
  useEffect(() => { refresh() }, [refresh])

  function reset() {
    stopRef.current = true
    setSessionId(null); setTurns([]); setBooking(null); setFlags({}); setEnded(false); setError(''); setInfo(''); setStaffText('')
  }

  /** 한 마디 — speaker 가 말한다. 결과 대화를 돌려준다 */
  async function step(current: LabTurn[], sid: string | null, speaker: 'agent' | 'staff') {
    if (!memo) throw new Error('메모에 강아지 이름을 먼저 적어 주세요.')
    const r = (await callLabTurn({ sessionId: sid, memo, turns: current, mode, preset, speaker })).data
    setSessionId(r.sessionId)
    setTurns(r.turns)
    if (r.booking) setBooking(r.booking)
    if (r.guarded && r.guarded.length > 0) { const g = r.guarded; setFlags(f => ({ ...f, [r.turns.length - 1]: g })) }
    setInfo(`오늘 ${r.usedToday}/${r.dailyLimit}턴 · ${r.meta.model} · ${r.meta.ms}ms · 약 ${r.meta.costKrw.toFixed(1)}원`)
    if (shouldStop(r)) setEnded(true)
    return r
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError('')
    try { await fn() } catch (e) { setError(friendlyError(e)) } finally { setBusy(false); refresh() }
  }

  // 수동: 직원 말을 넣고 상담원 차례
  const sendStaff = () => run(async () => {
    const text = staffText.trim()
    if (!text) return
    const next = [...turns, { role: 'staff' as const, text }]
    setTurns(next); setStaffText('')
    await step(next, sessionId, 'agent')
  })
  // 상담원 첫 마디(또는 시뮬레이터에서 한 마디씩)
  const agentFirst = () => run(async () => { await step(turns, sessionId, 'agent') })
  // 시뮬레이터: 상담원 ↔ 직원 자동
  const autoRun = () => run(async () => {
    stopRef.current = false
    let cur = turns
    let sid = sessionId
    for (let i = 0; i < SIM_STEP_LIMIT && !stopRef.current; i++) {
      const last = cur[cur.length - 1]
      const speaker = !last || last.role === 'staff' ? 'agent' : 'staff'
      const r = await step(cur, sid, speaker)
      cur = r.turns; sid = r.sessionId
      if (shouldStop(r)) break
    }
  })

  function openSession(s: LabSession) {
    stopRef.current = true
    setSessionId(s.id); setTurns(s.turns ?? []); setBooking(s.booking ?? null); setMode(s.mode); if (s.preset) setPreset(s.preset)
    setFlags({}); setEnded(false); setInfo('지난 대화를 불러왔어요. 메모는 지금 칸의 내용으로 이어 가요.')
  }
  const removeSession = (id: string) => run(async () => { await deleteSession(id); if (id === sessionId) reset() })

  const last = turns[turns.length - 1]
  const agentTurnNext = !last || last.role === 'staff'

  return <DocPage title="AI 전화 실험실">
    <p className="symptom-status"><b>운영자 실험 기능이에요.</b> 실제 전화는 걸지 않아요. 대화는 이 계정에만 남고, 아래 목록에서 지울 수 있어요.</p>

    <section className="health-sec stack" aria-labelledby="h-lab-memo">
      <h2 id="h-lab-memo">1. 예약 요청 (메모)</h2>
      <MemoPanel onMemoChange={onMemoChange} />
    </section>

    <section className="health-sec stack" aria-labelledby="h-lab-call">
      <h2 id="h-lab-call">2. 대화</h2>
      <div className="chips" role="group" aria-label="상대역">
        <button type="button" aria-pressed={mode === 'manual'} disabled={busy || turns.length > 0} onClick={() => setMode('manual')}>직원 역할 직접 입력</button>
        <button type="button" aria-pressed={mode === 'sim'} disabled={busy || turns.length > 0} onClick={() => setMode('sim')}>AI 직원 시뮬레이터</button>
      </div>
      {mode === 'sim' && <div className="chips" role="group" aria-label="직원 성격">
        {(Object.keys(PRESET_LABELS) as SimPreset[]).map(p => <button key={p} type="button" aria-pressed={preset === p} disabled={busy} onClick={() => setPreset(p)}>{PRESET_LABELS[p]}</button>)}
      </div>}

      <ol className="lab-log" aria-label="대화" aria-live="polite">
        {turns.map((t, i) => <li key={i} data-role={t.role}>
          <span className="lab-who">{t.role === 'agent' ? 'AI 상담원' : mode === 'sim' ? `직원 (AI · ${PRESET_LABELS[preset]})` : '직원 (직접 입력)'}</span>
          {t.text}
          {flags[i] && <span className="lab-flag"> · 서버가 고침: {flags[i].join(', ')}</span>}
        </li>)}
      </ol>
      {turns.length === 0 && <p className="muted small">상담원이 먼저 말해요. 첫 마디엔 「AI 상담원」 고지가 들어가요.</p>}

      {mode === 'manual' && !agentTurnNext && !ended && <label className="field">직원이 할 말
        <textarea value={staffText} maxLength={300} onChange={e => setStaffText(e.target.value)} placeholder="예: 네, 어떤 일로 예약하시나요?"
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void sendStaff() } }} />
      </label>}
      <div className="row hospital-btns" role="group" aria-label="대화 조작">
        {mode === 'manual' && agentTurnNext && !ended && <button type="button" className="btn btn-primary" disabled={busy || !memo} onClick={agentFirst}>{turns.length === 0 ? '상담원 첫 마디' : '상담원 다음 마디'}</button>}
        {mode === 'manual' && !agentTurnNext && !ended && <button type="button" className="btn btn-primary" disabled={busy || !staffText.trim()} onClick={sendStaff}>직원 말 보내기</button>}
        {mode === 'sim' && !ended && <button type="button" className="btn btn-primary" disabled={busy || !memo} onClick={autoRun}>자동으로 이어 가기 (최대 {SIM_STEP_LIMIT}마디)</button>}
        {mode === 'sim' && busy && <button type="button" className="btn btn-secondary" onClick={() => { stopRef.current = true }}>멈추기</button>}
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={reset}>새 대화</button>
      </div>
      {busy && <p className="muted small" role="status">다음 마디를 만드는 중…</p>}
      {ended && <p className="small" role="status">통화가 끝났어요. 「새 대화」로 다시 해 보세요.</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
      {info && <p className="muted small">{info}</p>}
    </section>

    <section className="health-sec stack" aria-labelledby="h-lab-booking">
      <h2 id="h-lab-booking">3. 확정 정보</h2>
      {!booking ? <p className="muted small">아직 없어요.</p> : <ul>
        <li>상태: {BOOKING_STATUS_LABELS[booking.status]}</li>
        <li>날짜·시간: {booking.date ?? '—'} {booking.time ?? ''}</li>
        {booking.bring.length > 0 && <li>챙겨 갈 것: {booking.bring.join(', ')}</li>}
        {booking.clinicRequests.length > 0 && <li>병원 쪽 요청: {booking.clinicRequests.join(', ')}</li>}
        {booking.ownerToConfirm.length > 0 && <li>보호자 확인할 것: {booking.ownerToConfirm.join(', ')}</li>}
      </ul>}
    </section>

    <section className="health-sec stack" aria-labelledby="h-lab-past">
      <h2 id="h-lab-past">지난 대화</h2>
      {sessions.length === 0 ? <p className="muted small">없어요.</p> : <ul className="lab-log">
        {sessions.map(s => <li key={s.id}>
          <span className="lab-who">{s.mode === 'sim' ? `시뮬레이터 · ${s.preset ? PRESET_LABELS[s.preset] : ''}` : '직접 입력'} · {s.turns?.length ?? 0}마디 · {s.memo?.dogName}</span>
          {s.turns?.[0]?.text.slice(0, 60)}
          <div className="row" style={{ gap: 8, marginTop: 6 }}>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => openSession(s)}>열기</button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => removeSession(s.id)}>지우기</button>
          </div>
        </li>)}
      </ul>}
    </section>
  </DocPage>
}
