// 예방접종 (2026-11-25 멘토 요청 — 똑닥처럼) — /dogs/:dogId/vaccines.
// 고정 일정(@shared/vaccines, WSAVA 2024 · 국내 안내)과 우리 기록으로 다음 예정일을 계산해 보여 준다. 병원이 정한 날을 적으면 그게 먼저.
// 🔴 날짜 사실만: 「맞혀야 해요」「늦었어요」 없음. 어떤 백신을 맞힐지는 수의사와 정한다 (VACCINE_DISCLAIMER)
// 고치기·지우기는 남긴 본인만 (체중·산책 기록과 같은 모양). 알림은 서버 vaccineTick 이 3일 전 · 당일 아침에
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { addDoc, collection, deleteDoc, deleteField, doc, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore'
import { daysBetween, findVaccine, nextDue, VACCINE_DISCLAIMER, VACCINE_MEMO_MAX, VACCINES, type VaccineRecord } from '@shared/vaccines'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import { canDeleteEntry } from '../lib/leftover'
import { friendlyError } from '../lib/errors'
import { topic } from '../lib/josa'
import { seoulDate } from '../lib/today'
import { createUserNameLookup } from '../lib/userNames'
import { ageLabel, daysLeftLabel, doseFields, doseFormError, planLine, VACCINE_MIN_DATE, type DoseForm } from '../lib/vaccines'
import AppLayout from '../components/AppLayout'
import dogHospital from '../assets/3d/dog_hospital.webp'
import { Badge, Button, Card, EmptyState, ErrorText, Field, LinkButton, Loading } from '../components/ui'

type Row = VaccineRecord & { id: string }
const EMPTY: DoseForm = { vaccineId: 'dhpp', at: '', nextDue: '', memo: '' }

export default function VaccinesPage() {
  const { dogId } = useParams()
  const { user } = useAuth()
  const { dogs, loading, stalled, offline, offlineBanner, error: dogsError } = useDogs()
  const dog = dogs.find(item => item.id === dogId)
  const [rows, setRows] = useState<{ dogId: string; list: Row[] } | null>(null)
  const [names, setNames] = useState<Map<string, string>>(new Map())
  const [form, setForm] = useState<DoseForm>(EMPTY)
  const [busy, setBusy] = useState(false)
  // 리스너 오류와 저장 오류를 따로 (2026-11-29 점검 B3-3) — 예전엔 거절된 저장이 되돌려지며 온 스냅샷이 setError('') 로 오류를 바로 지웠다
  const [error, setError] = useState('')
  const [listenError, setListenError] = useState('')
  const [notice, setNotice] = useState('')
  // 고치는 중인 기록 하나 · 처리 중인 기록 하나
  const [editId, setEditId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<DoseForm>(EMPTY)
  const [busyId, setBusyId] = useState<string | null>(null)
  // 2026-11-29 점검 B17: 켜 둔 채 자정을 넘기면 「N일 남음」이 어제 기준이었다 → 홈·이번 주처럼 30초마다 · 창으로 돌아올 때 다시
  const [today, setToday] = useState(seoulDate)
  useEffect(() => {
    const refresh = () => setToday(seoulDate())
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  const lookupName = useMemo(() => createUserNameLookup(), [user?.uid])
  const ownDogId = dog?.id
  useEffect(() => {
    if (!ownDogId) return
    return onSnapshot(query(collection(db, 'dogs', ownDogId, 'vaccines'), orderBy('at', 'desc'), limit(200)), snap => {
      setRows({ dogId: ownDogId, list: snap.docs.map(d => ({ ...d.data() as VaccineRecord, id: d.id })) })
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

  const title = dog ? `${dog.name} 예방접종` : '예방접종'
  if (loading) return <AppLayout title={title}><Loading slow={stalled} /></AppLayout>
  if (dogsError) return <AppLayout title={title}><ErrorText message={dogsError} /></AppLayout>
  if (!dog && offline) return <AppLayout title={title} offline><Card><p className="muted">이 기기에 저장된 강아지 정보가 아직 없어요. 연결되면 바로 불러와요.</p></Card></AppLayout>
  if (!dog) return <AppLayout title={title}>
    <Card><h2>강아지를 찾을 수 없어요</h2><p><Link className="link" to="/dogs">건강으로 가기</Link></p></Card>
  </AppLayout>

  const formError = doseFormError(form, today)
  const editError = doseFormError(editForm, today)
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!user || !dog || busy || formError) return
    setBusy(true); setError(''); setNotice('')
    try {
      await addDoc(collection(db, 'dogs', dog.id, 'vaccines'), { ...doseFields(form), by: user.uid, createdAt: serverTimestamp() })
      setNotice(`${findVaccine(form.vaccineId)?.name ?? '접종'} 기록을 남겼어요.`)
      setForm({ ...EMPTY, vaccineId: form.vaccineId })
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  // 고치기 — 비운 칸(다음 접종일 · 메모)은 지운다. by·createdAt 은 그대로 (규칙)
  async function saveEdit(event: FormEvent, row: Row) {
    event.preventDefault()
    if (!user || !dog || busyId || editError) return
    setBusyId(row.id); setError(''); setNotice('')
    try {
      const f = doseFields(editForm)
      await updateDoc(doc(db, 'dogs', dog.id, 'vaccines', row.id), {
        vaccineId: f.vaccineId, at: f.at, nextDue: f.nextDue ?? deleteField(), memo: f.memo ?? deleteField(),
      })
      setEditId(null)
      setNotice('기록을 고쳤어요.')
    } catch (e) { setError(friendlyError(e)) } finally { setBusyId(null) }
  }
  async function remove(row: Row) {
    if (!user || !dog || busyId) return
    const name = findVaccine(row.vaccineId)?.name ?? '접종'
    if (!window.confirm(`${row.at} ${name} 기록을 지울까요? 지우면 되돌릴 수 없어요.`)) return
    setBusyId(row.id); setError(''); setNotice('')
    try {
      await deleteDoc(doc(db, 'dogs', dog.id, 'vaccines', row.id))
      if (editId === row.id) setEditId(null)
      setNotice('기록을 지웠어요.')
    } catch (e) { setError(friendlyError(e)) } finally { setBusyId(null) }
  }

  const doses = list ?? []
  const plan = VACCINES.map(info => ({ info, next: nextDue(info, dog.birthYm, doses, today) }))
  const age = ageLabel(dog.birthYm, today)
  return <AppLayout title={title} pet={dogHospital} offline={offlineBanner}>
    <p className="muted small lead">{VACCINE_DISCLAIMER}{age && ` · ${dog.name}${topic(dog.name)} 지금 ${age}`}</p>
    <ErrorText message={error || listenError} />
    <div className="cols">
      <div className="stack">
        <Card className="stat-card">
          <h2>다음 접종</h2>
          {!list ? !error && <Loading /> : <ul className="feed" aria-label="다음 접종 목록">{plan.map(({ info, next }) => { const line = planLine(info, next); return <li key={info.id}>
            <div className="feed-main">
              <span><b>{info.name}</b> <Badge tone={info.core ? 'accent' : 'neutral'}>{info.core ? '핵심' : '선택'}</Badge></span>
              <span className="muted small num">{line.text}</span>
            </div>
            {line.countdown && next.due && <div className="feed-side"><span className="num small" aria-label={`${info.name} 예정일까지`}>{daysLeftLabel(daysBetween(today, next.due))}</span></div>}
          </li> })}</ul>}
          {/* 12/5 읽기 편하게: 계산 · 알림 설명은 접어 둔다 (문장은 그대로) */}
          <details className="fold fold-src">
            <summary>날짜 계산 · 알림은 어떻게 되나요</summary>
            <div className="stack fold-body" style={{ gap: 6 }}>
              <p className="muted small">날짜는 종합백신 · 광견병만 출처의 주령 · 간격으로 계산해요. 선택 백신은 기록에 병원에서 정한 다음 접종일을 적으면 그 날을 보여 줘요.</p>
              <p className="muted small">예정일 3일 전 · 당일 아침에 알림이 가요 — 기록이 있는 종합백신 · 광견병과, 병원에서 정한 날을 적은 선택 백신만 (「내 정보」에서 알림을 켠 폰).</p>
            </div>
          </details>
        </Card>
        <Card>
          <form className="stack" onSubmit={save} aria-label="접종 기록 남기기"><fieldset className="stack" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
            <h2>접종 남기기</h2>
            <Field label="백신"><select value={form.vaccineId} onChange={e => setForm({ ...form, vaccineId: e.target.value })}>
              {VACCINES.map(v => <option key={v.id} value={v.id}>{v.name} ({v.abbr})</option>)}
            </select></Field>
            <Field label="맞은 날"><input type="date" required min={VACCINE_MIN_DATE} max={today} value={form.at} onChange={e => setForm({ ...form, at: e.target.value })} /></Field>
            <Field label="다음 접종일 (선택)" hint="병원에서 정해 준 날이 있으면 적어 주세요. 계산보다 먼저 써요"><input type="date" min={form.at || undefined} value={form.nextDue} onChange={e => setForm({ ...form, nextDue: e.target.value })} /></Field>
            <Field label="메모 (선택)"><input type="text" maxLength={VACCINE_MEMO_MAX} placeholder="병원 이름 등" value={form.memo} onChange={e => setForm({ ...form, memo: e.target.value })} /></Field>
            <p className="muted small" role="status">{notice}</p>
            {formError && !busy && form.at !== '' && <p className="muted small" style={{ margin: 0 }}>{formError}</p>}
            <Button type="submit" block disabled={!!formError}>{busy ? '남기는 중…' : '접종 남기기'}</Button>
          </fieldset></form>
        </Card>
      </div>
      <div className="stack">
        <Card className="stat-card">
          <h2>기록</h2>
          {!list ? !error && <Loading /> : list.length === 0
            ? <EmptyState title="아직 접종 기록이 없어요." />
            : <ul className="feed" aria-label="접종 기록 목록">{list.map(row => {
                const name = findVaccine(row.vaccineId)?.name ?? row.vaccineId
                return <li key={row.id}>
                  {editId === row.id
                    ? <form className="stack" style={{ flex: 1 }} aria-label="접종 기록 고치기" onSubmit={e => saveEdit(e, row)}><fieldset className="stack" disabled={busyId !== null} style={{ border: 0, padding: 0, margin: 0 }}>
                        <Field label="백신"><select value={editForm.vaccineId} onChange={e => setEditForm({ ...editForm, vaccineId: e.target.value })}>
                          {VACCINES.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                        </select></Field>
                        <Field label="맞은 날"><input type="date" required min={VACCINE_MIN_DATE} max={today} value={editForm.at} onChange={e => setEditForm({ ...editForm, at: e.target.value })} /></Field>
                        <Field label="다음 접종일 (선택)"><input type="date" value={editForm.nextDue} onChange={e => setEditForm({ ...editForm, nextDue: e.target.value })} /></Field>
                        <Field label="메모 (선택)"><input type="text" maxLength={VACCINE_MEMO_MAX} value={editForm.memo} onChange={e => setEditForm({ ...editForm, memo: e.target.value })} /></Field>
                        {editError && <p className="muted small" style={{ margin: 0 }}>{editError}</p>}
                        <div className="row">
                          <Button type="submit" disabled={!!editError}>{busyId === row.id ? '고치는 중…' : '고친 내용 저장'}</Button>
                          <Button type="button" variant="secondary" onClick={() => setEditId(null)}>그만두기</Button>
                        </div>
                      </fieldset></form>
                    : <>
                      <div className="feed-main">
                        <b>{name}</b>
                        <span className="muted small num">{row.at} · {names.get(row.by) ?? '…'}{row.nextDue && ` · 다음 ${row.nextDue}`}</span>
                        {row.memo && <span className="muted small break">{row.memo}</span>}
                      </div>
                      {canDeleteEntry(row.by, user?.uid, dog.members) && <div className="feed-side">
                        {row.by === user?.uid && <Button variant="secondary" className="quiet-row-btn" aria-label={`${row.at} ${name} 기록 고치기`} disabled={busyId !== null}
                          onClick={() => { setEditId(row.id); setEditForm({ vaccineId: row.vaccineId, at: row.at, nextDue: row.nextDue ?? '', memo: row.memo ?? '' }); setNotice('') }}>고치기</Button>}
                        <Button variant="secondary" className="quiet-row-btn" aria-label={`${row.at} ${name} 기록 지우기`} disabled={busyId !== null} onClick={() => remove(row)}>{busyId === row.id ? '지우는 중…' : '지우기'}</Button>
                      </div>}
                    </>}
                </li>
              })}</ul>}
        </Card>
        {/* 12/5: 여섯 백신의 일정은 블록 하나로 접는다 — 펼치면 예전 그대로 */}
        <details className="fold-card vaccine-schedule">
          <summary><span className="fold-card-title"><h2>출처에 적힌 일정</h2><span className="muted small">백신 {VACCINES.length}가지 · WSAVA 2024</span></span></summary>
          <div className="stack fold-body">
          <p className="muted small">WSAVA(세계소동물수의사회) 2024 백신 지침과 국내 안내를 옮긴 거예요. {VACCINE_DISCLAIMER}.</p>
          <div className="stack" aria-label="출처에 적힌 일정">{VACCINES.map(v => <details key={v.id} className="more">
            <summary>{v.name} · {v.core ? '핵심' : '선택'}</summary>
            <p>{v.description}</p>
            <p className="small">처음: {v.scheduleText}</p>
            <p className="small">그 뒤: {v.adultText}</p>
            {v.note && <p className="small">{v.note}</p>}
            <p className="muted small">출처: {v.sources.map((s, i) => <span key={s.url}>{i > 0 && ' · '}<a className="link" href={s.url} target="_blank" rel="noreferrer">{s.title}</a></span>)}</p>
          </details>)}</div>
          </div>
        </details>
      </div>
    </div>
    {/* 11/26 건강 정보 묶음 — 월령별 일반 정보 (A3) */}
    <p className="small"><Link className="link" to={`/health?dog=${encodeURIComponent(dog.id)}#stages`}>시기별 건강 정보 보기</Link></p>
    {/* 12/5: 건강은 한 번에 한 마리 — 이 강아지를 들고 돌아간다 */}
    <LinkButton variant="secondary" to={`/dogs?dog=${encodeURIComponent(dog.id)}`}>건강으로</LinkButton>
  </AppLayout>
}
