// 병원 기록 (2026-11-25 경진대회 심사위원 제안 「진단서 보관」) — /dogs/:dogId/vet-docs. 「강아지 정보」의 「체중 기록」 옆에서 들어온다.
// 검진 결과지·진단서·처방전 사진(또는 PDF)을 보관하고, 원하면 정해 둔 칸만 AI 로 옮겨 적는다 (readVetDoc).
// 🔴 적힌 것을 그대로 옮길 뿐 — 해석·요약·건강 판정 문장은 화면에도 없다 (CLAUDE.md). 옮긴 값은 사용자가 확인·고친 뒤에만 저장.
// 🔴 체중은 「체중 기록에도 남기기」를 눌렀을 때만 체중 기록이 된다 (자동 아님).
// 파일은 가족만 (storage.rules) · 목록·지우기 규칙은 firestore.rules vetDocs. 개인정보처리방침 「병원 기록」 항목과 같이 고친다.
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { VET_DOC_KINDS, VET_DOC_MAX, type VetDoc, type VetDocKind, type VetDocRead } from '@shared/vetDocs'
import { callable, db } from '../firebase'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import { canDeleteEntry } from '../lib/leftover'
import { friendlyError } from '../lib/errors'
import { seoulDate } from '../lib/today'
import { emptyVetDocForm, extractedLines, fillFromRead, vetDocPayload, type VetDocForm } from '../lib/vetDocForm'
import { addWeightFromVetDoc, deleteVetDoc, fetchVetFile, PDF_READ_MAX_BYTES, prepareVetFile, saveVetDoc, type PreparedFile } from '../lib/vetDocs'
import AppLayout from '../components/AppLayout'
import { Button, Card, EmptyState, ErrorText, Field, LinkButton, Loading } from '../components/ui'
import dogHospital from '../assets/3d/dog_hospital.webp'
import '../styles/vetdocs.css'

type Row = VetDoc & { id: string }
const readVetDoc = callable<{ imageBase64: string; mimeType: string }, VetDocRead>('readVetDoc')
const TRANSCRIBE_LINE = '적힌 내용을 그대로 옮겨요. 내용 해석이나 진단은 하지 않아요.'
const isPdfPath = (path: string) => path.endsWith('.pdf')

export default function VetDocsPage() {
  const { dogId } = useParams()
  const { user } = useAuth()
  const { dogs, loading, stalled, offline, offlineBanner, error: dogsError } = useDogs()
  const dog = dogs.find(item => item.id === dogId)
  const [rows, setRows] = useState<{ dogId: string; list: Row[] } | null>(null)
  const [file, setFile] = useState<PreparedFile | null>(null)
  const [form, setForm] = useState<VetDocForm>(() => emptyVetDocForm(seoulDate()))
  const [busy, setBusy] = useState<'' | 'file' | 'read' | 'save' | 'weight'>('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  // 방금 저장한 서류의 체중 — 「체중 기록에도 남길까요?」 (누르기 전엔 아무것도 안 바뀐다)
  const [offerKg, setOfferKg] = useState<number | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const lock = useRef(false)
  const ownDogId = dog?.id

  useEffect(() => {
    if (!ownDogId) return
    return onSnapshot(query(collection(db, 'dogs', ownDogId, 'vetDocs'), orderBy('date', 'desc'), limit(100)), snap => {
      setRows({ dogId: ownDogId, list: snap.docs.map(d => ({ ...d.data() as VetDoc, id: d.id })) })
    }, e => setError(friendlyError(e)))
  }, [ownDogId])
  // 미리보기 주소는 바뀌거나 화면을 떠날 때 돌려준다
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.previewUrl) }, [file])

  if (loading) return <AppLayout title="병원 기록"><Loading slow={stalled} /></AppLayout>
  if (dogsError) return <AppLayout title="병원 기록"><ErrorText message={dogsError} /></AppLayout>
  if (!dog && offline) return <AppLayout title="병원 기록" offline><Card><p className="muted">이 기기에 저장된 강아지 정보가 아직 없어요. 연결되면 바로 불러와요.</p></Card></AppLayout>
  if (!dog) return <AppLayout title="병원 기록">
    <Card><h2>강아지를 찾을 수 없어요</h2><p><Link className="link" to="/dogs">건강으로 가기</Link></p></Card>
  </AppLayout>

  const list = rows && rows.dogId === ownDogId ? rows.list : null
  const set = (key: keyof VetDocForm) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }))
  const canRead = !!file && (!file.isPdf || file.blob.size <= PDF_READ_MAX_BYTES)
  const hasExtra = [form.weightKg, form.bodyCondition, form.prescriptionFood, form.dailyAmountG, form.nextVisit, form.notes].some(v => v.trim() !== '')

  async function choose(picked?: File) {
    if (!picked || lock.current) return
    lock.current = true; setBusy('file'); setError(''); setNotice(''); setOfferKg(null)
    try {
      setFile(await prepareVetFile(picked))
      setForm(emptyVetDocForm(seoulDate()))
    } catch (e) { setError(e instanceof Error && /[가-힣]/.test(e.message) ? e.message : '파일을 열지 못했어요. 다른 사진이나 PDF 로 해 주세요.') }
    finally { lock.current = false; setBusy('') }
  }
  // 옮겨 적기 — 고른 경우에만 서버(→ Anthropic)로 보낸다. 결과는 빈칸 채우기, 저장은 아직 아님
  async function transcribe() {
    if (!file || !canRead || lock.current) return
    lock.current = true; setBusy('read'); setError(''); setNotice('')
    try {
      const { data } = await readVetDoc({ imageBase64: file.base64, mimeType: file.mimeType })
      setForm(f => fillFromRead(f, data))
      const filled = extractedLines(data.extracted).length + (data.date ? 1 : 0) + (data.clinic ? 1 : 0)
      setNotice(!data.readable || filled === 0 ? '옮길 항목을 찾지 못했어요. 필요한 칸은 직접 적어 주세요.' : `${filled}칸을 옮겨 적었어요. 서류와 같은지 확인하고 저장해 주세요.`)
    } catch (e) { setError(friendlyError(e)) }
    finally { lock.current = false; setBusy('') }
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!user || !dog || !file || lock.current) return
    const checked = vetDocPayload(form)
    if (!checked.ok) { setError(checked.error); return }
    lock.current = true; setBusy('save'); setError(''); setNotice('')
    try {
      await saveVetDoc(dog.id, user.uid, file, checked.data)
      setFile(null); setForm(emptyVetDocForm(seoulDate()))
      setOfferKg(checked.data.extracted?.weightKg ?? null)
      setNotice('병원 기록을 저장했어요.')
    } catch (e) { setError(friendlyError(e)) }
    finally { lock.current = false; setBusy('') }
  }
  async function addWeight() {
    if (!user || !dog || offerKg == null || lock.current) return
    lock.current = true; setBusy('weight'); setError('')
    try {
      await addWeightFromVetDoc(dog.id, user.uid, offerKg)
      setNotice(`${offerKg} kg 을 체중 기록에 남겼어요. 하루 권장 열량도 이 체중으로 다시 계산돼요.`)
      setOfferKg(null)
    } catch (e) { setError(friendlyError(e)) }
    finally { lock.current = false; setBusy('') }
  }
  async function remove(row: Row) {
    if (!dog || busyId) return
    if (!window.confirm(`${row.date} ${row.kind}을(를) 지울까요? 원본 파일도 같이 지워지고 되돌릴 수 없어요.`)) return
    setBusyId(row.id); setError(''); setNotice('')
    try {
      await deleteVetDoc(dog.id, row.id, row.storagePath)
      setNotice('병원 기록을 지웠어요.')
    } catch (e) { setError(friendlyError(e)) } finally { setBusyId(null) }
  }

  return <AppLayout title={`${dog.name} 병원 기록`} pet={dogHospital} offline={offlineBanner}>
    <p className="muted small lead">검진 결과지 · 진단서 · 처방전을 사진이나 PDF 로 보관해요. 함께 보는 가족만 볼 수 있어요.</p>
    <ErrorText message={error} />
    <p className="muted small vet-notice" role="status">{notice}</p>
    {offerKg != null && <Card tone="sky">
      <h2>체중 기록에도 남길까요?</h2>
      <p className="small">서류에 적힌 체중 <b className="num">{offerKg} kg</b> 을 오늘 체중 기록으로 남겨요. 강아지 정보의 체중도 이 값으로 바뀌고, 하루 권장 열량이 새로 계산돼요.</p>
      <div className="row">
        <Button onClick={addWeight} disabled={busy !== ''}>{busy === 'weight' ? '남기는 중…' : '체중 기록에도 남기기'}</Button>
        <Button variant="secondary" onClick={() => setOfferKg(null)} disabled={busy !== ''}>남기지 않기</Button>
      </div>
    </Card>}
    <div className="cols">
      <Card>
        <h2>새 기록</h2>
        {!file ? <label className="drop" aria-disabled={busy !== ''}>
          <span>결과지 · 진단서 · 처방전</span>
          <span className="drop-cta">{busy === 'file' ? '여는 중…' : '사진이나 PDF 고르기'}</span>
          <input className="sr-only" type="file" accept="image/*,application/pdf" disabled={busy !== ''} onChange={e => { void choose(e.target.files?.[0]); e.target.value = '' }} />
        </label> : <form className="stack" onSubmit={save} aria-label="병원 기록 저장"><fieldset className="stack" disabled={busy !== ''} style={{ border: 0, padding: 0, margin: 0 }}>
          <div className="vet-preview">
            {file.isPdf ? <span className="vet-thumb" aria-hidden="true">PDF</span> : <img className="vet-thumb" src={file.previewUrl} alt="고른 사진" />}
            <span className="small">{file.isPdf ? 'PDF 파일' : '사진'} · 저장하면 원본이 보관돼요</span>
          </div>
          <div className="vet-transcribe-note stack">
            <p className="small" style={{ margin: 0 }}><b>{TRANSCRIBE_LINE}</b></p>
            <Button type="button" variant="secondary" onClick={transcribe} disabled={!canRead}>{busy === 'read' ? '옮겨 적는 중…' : '사진에서 항목 옮겨 적기'}</Button>
            <p className="muted small" style={{ margin: 0 }}>{canRead
              ? '누르면 이 파일이 AI(Anthropic)로 보내져 아래 칸만 채워요. 누르지 않아도 직접 적어서 저장할 수 있어요.'
              : 'PDF 가 5MB 보다 커서 옮겨 적기는 안 돼요. 칸은 직접 적어 주세요.'}</p>
          </div>
          <div className="vet-fields">
            <Field label="종류"><select value={form.kind} onChange={e => setForm(f => ({ ...f, kind: e.target.value as VetDocKind }))}>{VET_DOC_KINDS.map(k => <option key={k} value={k}>{k}</option>)}</select></Field>
            <Field label="서류 날짜"><input type="date" required value={form.date} onChange={set('date')} /></Field>
            <Field label="병원 이름 (선택)"><input value={form.clinic} maxLength={VET_DOC_MAX.clinic} onChange={set('clinic')} /></Field>
          </div>
          {/* 옮겨 적은(또는 적은) 칸이 있으면 펼쳐 둔다 — 확인 없이 저장되지 않게 */}
          <details className="more" open={hasExtra || undefined}>
            <summary>서류에 적힌 항목 (선택)</summary>
            <div className="vet-fields">
              <Field label="체중 (kg)"><input type="number" inputMode="decimal" min="0.01" max="119.99" step="any" value={form.weightKg} onChange={set('weightKg')} /></Field>
              <Field label="신체충실지수 (적힌 그대로)" hint="예: 5/9"><input value={form.bodyCondition} maxLength={VET_DOC_MAX.bodyCondition} onChange={set('bodyCondition')} /></Field>
              <Field label="처방 사료 이름"><input value={form.prescriptionFood} maxLength={VET_DOC_MAX.prescriptionFood} onChange={set('prescriptionFood')} /></Field>
              <Field label="하루 급여량 (g)"><input type="number" inputMode="decimal" min="0.1" max="5000" step="any" value={form.dailyAmountG} onChange={set('dailyAmountG')} /></Field>
              <Field label="다음 방문일"><input type="date" value={form.nextVisit} onChange={set('nextVisit')} /></Field>
              <Field label="메모 (적힌 문장 그대로)"><input value={form.notes} maxLength={VET_DOC_MAX.notes} onChange={set('notes')} /></Field>
            </div>
          </details>
          <div className="row">
            <Button type="submit">{busy === 'save' ? '저장하는 중…' : '병원 기록 저장'}</Button>
            <Button type="button" variant="secondary" onClick={() => { setFile(null); setForm(emptyVetDocForm(seoulDate())); setNotice('') }}>그만두기</Button>
          </div>
        </fieldset></form>}
      </Card>
      <Card className="stat-card">
        <h2>보관한 기록</h2>
        {!list ? !error && <Loading /> : list.length === 0
          ? <EmptyState title="아직 보관한 병원 기록이 없어요." />
          : <ul className="feed" aria-label="병원 기록 목록">{list.map(row => <VetDocItem key={row.id} row={row} mine={canDeleteEntry(row.by, user?.uid, dog.members)} hold={busy === 'save'} busy={busyId === row.id} disabled={busyId !== null} onDelete={() => remove(row)} />)}</ul>}
      </Card>
    </div>
    <p className="muted small">견강하게는 서류 내용을 판단하지 않아요. 궁금한 점은 진료한 수의사에게 물어보세요.</p>
    <LinkButton variant="secondary" to={`/dogs?dog=${dog.id}`}>건강으로</LinkButton>
  </AppLayout>
}

/** 목록 한 줄 — 사진은 작은 그림, PDF 는 표시만. 「원본 보기」를 누르면 그때 받아 온다 (규칙을 거쳐서) */
function VetDocItem({ row, mine, hold, busy, disabled, onDelete }: { row: Row; mine: boolean; hold: boolean; busy: boolean; disabled: boolean; onDelete: () => void }) {
  const pdf = isPdfPath(row.storagePath)
  const [url, setUrl] = useState('')
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  // 다시 열면 다시 받는다 (2026-11-29 점검 B14 — 한 번 실패하면 새로고침 전까지 계속 실패 문구였다)
  const [attempt, setAttempt] = useState(0)
  // 사진이면 작은 그림용으로 바로 받는다. PDF 는 「원본 보기」 때
  // hold: 내가 저장하는 중(문서는 올라갔고 파일은 올라가는 중)에는 기다린다 — 없는 파일을 먼저 찾다가 404 가 찍혔다 (2026-12-06)
  const want = (!pdf || open) && !hold
  useEffect(() => {
    if (!want || url || failed) return
    let active = true
    // 2026-11-29 M4 — 저장은 문서 먼저 → 파일 순서라, 방금 저장한 줄은 파일이 아직 올라가는 중일 수 있다. 「없음」이면 잠깐 뒤 몇 번 더 받아 본다
    let timer: ReturnType<typeof setTimeout> | undefined
    const tryFetch = (left: number) => fetchVetFile(row.storagePath)
      .then(blob => { if (active) setUrl(URL.createObjectURL(blob)) })
      .catch((e: unknown) => {
        if (!active) return
        if (left > 0 && (e as { code?: string })?.code === 'storage/object-not-found') timer = setTimeout(() => void tryFetch(left - 1), 1000)
        else setFailed(true)
      })
    void tryFetch(8)
    return () => { active = false; if (timer) clearTimeout(timer) }
  }, [want, url, failed, attempt, row.storagePath])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const lines = extractedLines(row.extracted)
  return <li className="vet-doc-row">
    {pdf || !url ? <span className="vet-thumb" aria-hidden="true">{pdf ? 'PDF' : failed ? '!' : '…'}</span> : <img className="vet-thumb" src={url} alt="" />}
    <div className="feed-main">
      <b className="num">{row.date} · {row.kind}</b>
      {row.clinic && <span className="small">{row.clinic}</span>}
      {lines.length > 0 && <ul className="vet-extracted muted small" aria-label="옮겨 적은 항목">{lines.map(l => <li key={l}>{l}</li>)}</ul>}
    </div>
    <div className="feed-side">
      <Button variant="secondary" className="quiet-row-btn" aria-expanded={open} aria-label={`${row.date} ${row.kind} 원본 ${open ? '닫기' : '보기'}`} onClick={() => { if (!open && failed) { setFailed(false); setAttempt(a => a + 1) } setOpen(o => !o) }}>{open ? '닫기' : '원본 보기'}</Button>
      {mine && <Button variant="secondary" className="quiet-row-btn" aria-label={`${row.date} ${row.kind} 지우기`} disabled={disabled} onClick={onDelete}>{busy ? '지우는 중…' : '지우기'}</Button>}
    </div>
    {open && <div className="vet-open">
      {failed ? <p className="small">원본을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>
        : !url ? <Loading />
        : pdf ? <a className="link" href={url} target="_blank" rel="noopener noreferrer" download={`${row.date}_${row.kind}.pdf`}>PDF 열기</a>
        : <img className="vet-original" src={url} alt={`${row.date} ${row.kind} 원본`} />}
    </div>}
  </li>
}
