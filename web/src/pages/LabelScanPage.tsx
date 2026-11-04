import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { addDoc, collection, deleteField, doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { dailyKcalDetail } from '@shared/nutrition'
import { estimateCarbPercent, estimateKcalPerKg, foodNameKey, type Food, type FoodMatch, type LabelResult } from '@shared'
import { db, functions } from '../firebase'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import { labelImage } from '../lib/labelImage'
import { withoutHidden } from '../lib/hiddenFoods'
import { setHiddenFood, useSavedFoods } from '../lib/savedFoods'
import AppLayout from '../components/AppLayout'
import GramsLine from '../components/GramsLine'
import EstimateNote from '../components/EstimateNote'
import { Badge, Button, Card, ErrorText, Field, LinkButton } from '../components/ui'
import dogLabel from '../assets/3d/dog_label.webp'

const nutrients = { crudeProtein: '조단백', crudeFat: '조지방', crudeFiber: '조섬유', crudeAsh: '조회분', moisture: '수분' } as const
type Nutrient = keyof typeof nutrients
// gramsPerPiece: 간식 1개 무게 g (2026-10-27 기능 2차 D) — AI 가 읽지 않고 사람이 적는 칸
type Form = Record<Nutrient | 'kcalPerKg' | 'gramsPerPiece', string> & { productName: string; brand: string; target: string; kind: string }
const readLabel = httpsCallable<{ imageBase64: string; mimeType: string }, LabelResult>(functions, 'readLabel')
const numberOrNull = (value: string) => value.trim() === '' ? null : Number(value)
const text = (value: number | null | undefined) => value == null ? '' : String(value)
// 고치기 화면은 서버 읽기 결과 없이 시작한다 — 폼을 그리는 데 필요한 모양만 맞춘 빈 결과
const EMPTY_RESULT = { readable: true, existing: [], kcalUnitNote: null, calcium: null, phosphorus: null } as unknown as LabelResult

export default function LabelScanPage() {
  const { user } = useAuth()
  const { hiddenIds } = useSavedFoods()
  const { dogs, loading: dogsLoading, error: dogsError } = useDogs()
  const [params] = useSearchParams()
  const source = params.get('source') === 'upload' ? 'upload' : 'camera'
  const navigate = useNavigate()
  const sourceQuery = (next: string) => new URLSearchParams([...Array.from(params.entries()).filter(([k]) => k !== 'source'), ['source', next]]).toString()
  const [result, setResult] = useState<LabelResult | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<FoodMatch | null>(null)
  // 서버가 준 「이미 등록된 제품」 후보에서 내가 숨긴 것만 뺀다 (숨기면 바로 사라진다)
  const existing = result ? withoutHidden(result.existing, hiddenIds, f => f.foodId) : []
  // 저장 직후 카드에 하루 급여량 줄을 그리려고 제품의 종류·열량도 같이 들고 있는다
  const [saved, setSaved] = useState<{ id: string; kind: string; kcalPerKg: number | null; kcalEstimated: number | null } | null>(null)
  const [chosenDog, setChosenDog] = useState(params.get('dog') ?? '')
  // ?edit=<foodId> — 이미 저장한 제품의 숫자가 틀렸을 때 고치는 화면 (2026-10-20 진기 요청).
  // 직접 등록한 제품만 고친다 (규칙: foods 수정은 올린 사람만). 성분표를 다시 찍으면 폼이 새 숫자로 채워지고, 저장해야 반영된다.
  const editId = params.get('edit')
  const [editReady, setEditReady] = useState(false)
  const [edited, setEdited] = useState(false)
  useEffect(() => {
    setSaved(null); setEdited(false); setEditReady(false); setResult(null); setForm(null); setPreview(''); setError('')
    if (!editId || !user) return
    let active = true
    getDoc(doc(db, 'foods', editId)).then(snap => {
      if (!active) return
      if (!snap.exists()) { setError('제품을 찾을 수 없어요.'); return }
      const food = snap.data() as Food
      if (food.createdBy !== user.uid) { setError('직접 등록한 제품만 고칠 수 있어요.'); return }
      if (food.kind === 'human') { setError('사람 음식은 고칠 숫자가 없어요.'); return }
      setResult(EMPTY_RESULT)
      setForm({ productName: food.productName, brand: food.brand ?? '', target: food.target ?? '', kind: food.kind,
        crudeProtein: text(food.crudeProtein), crudeFat: text(food.crudeFat), crudeFiber: text(food.crudeFiber),
        crudeAsh: text(food.crudeAsh), moisture: text(food.moisture), kcalPerKg: text(food.kcalPerKg), gramsPerPiece: text(food.gramsPerPiece) })
      setEditReady(true)
    }).catch(e => { if (active) setError(friendlyError(e)) })
    return () => { active = false }
  }, [editId, user])
  const dogId = dogs.find(dog => dog.id === chosenDog)?.id ?? dogs[0]?.id
  const values = form ? Object.fromEntries(Object.keys(nutrients).map(key => [key, numberOrNull(form[key as Nutrient])])) : {}
  const kcal = form ? numberOrNull(form.kcalPerKg) : null
  // 1개 무게는 간식에만 — 사료를 「개」로 세지 않는다
  const perPiece = form?.kind === 'treat' ? numberOrNull(form.gramsPerPiece) : null
  const estimated = kcal == null ? estimateKcalPerKg(values) : null
  const carb = estimateCarbPercent(values)
  function complete(id: string, info: { kind: string; kcalPerKg: number | null; kcalEstimated: number | null }) {
    if (params.get('from') === 'record' && params.get('dog')) {
      navigate(`/records/new?${new URLSearchParams({ dog: params.get('dog')!, food: id })}`, { replace: true })
    } else setSaved({ id, ...info })
  }
  async function scan(file?: File) {
    if (!file || lock.current) return
    // 고치기 화면에서 다시 찍을 땐 지금 폼을 지우지 않는다 — AI 가 이름 등을 못 읽으면 원래 값을 그대로 쓴다
    const before = form
    lock.current = true; setBusy(true); setError(''); setPendingDelete(null); setPreview('')
    if (!editId) { setResult(null); setForm(null) }
    try {
      const image = await labelImage(file)
      setPreview(image)
      const { data } = await readLabel({ imageBase64: image.split(',')[1], mimeType: 'image/jpeg' })
      setResult(editId ? { ...data, existing: [] } : data)
      setForm(({ productName: data.productName ?? (editId ? before?.productName ?? '' : ''), brand: data.brand ?? (editId ? before?.brand ?? '' : ''), target: data.target ?? (editId ? before?.target ?? '' : ''), kind: data.kind ?? (editId ? before?.kind ?? '' : ''),
        crudeProtein: data.crudeProtein?.toString() ?? '', crudeFat: data.crudeFat?.toString() ?? '', crudeFiber: data.crudeFiber?.toString() ?? '',
        crudeAsh: data.crudeAsh?.toString() ?? '', moisture: data.moisture?.toString() ?? '', kcalPerKg: data.kcalPerKg?.toString() ?? '',
        gramsPerPiece: editId ? before?.gramsPerPiece ?? '' : '' }))
    } catch (e) {
      const failure = e as { code?: string; message?: string }
      setError(failure.code === 'functions/unauthenticated' ? '로그인이 풀렸어요. 새로고침하고 다시 로그인해 주세요.' : failure.code === 'functions/invalid-argument' ? failure.message ?? '사진 형식·크기 문제' : failure.code === 'functions/resource-exhausted' ? '오늘 읽을 수 있는 3장을 다 썼어요. 내일 다시 찍어 주세요.' : failure.code === 'functions/unavailable' ? '연결이 불안정해요. 잠시 뒤 다시 찍어 주세요.' : '성분표를 읽지 못했어요. 표가 다 들어오게 가까이서 다시 찍어 주세요.')
    } finally { lock.current = false; setBusy(false) }
  }
  async function hideExisting() {
    if (!pendingDelete || !user || lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      // 공용 제품은 지우지 않고 내 목록에서만 숨긴다 — 다른 사용자에게는 그대로 보인다
      await setHiddenFood(user.uid, pendingDelete.foodId, true)
      setPendingDelete(null)
    } catch (e) { setError(friendlyError(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!form || !user || lock.current) return
    if (!form.productName.trim() || !['feed', 'treat'].includes(form.kind)) { setError('제품 이름과 종류를 입력해 주세요.'); return }
    if (Object.values(values).some(value => value != null && (!Number.isFinite(value) || value < 0 || value > 100)) || (kcal != null && (!Number.isFinite(kcal) || kcal <= 0))) {
      setError('성분은 0~100%, 열량은 0보다 큰 숫자로 입력해 주세요.'); return
    }
    if (perPiece != null && (!Number.isFinite(perPiece) || perPiece < 0.1 || perPiece > 500)) { setError('1개 무게는 0.1~500 g 으로 입력해 주세요.'); return }
    lock.current = true; setBusy(true); setError('')
    try {
      const productName = form.productName.trim()
      if (editId) {
        await updateDoc(doc(db, 'foods', editId), {
          kind: form.kind, productName, nameKey: foodNameKey(productName),
          brand: form.brand.trim() || null, target: form.target.trim() || null,
          ...values, kcalPerKg: kcal, kcalEstimated: estimated,
          gramsPerPiece: perPiece ?? deleteField(),
        })
        setEdited(true)
        return
      }
      const ref = await addDoc(collection(db, 'foods'), {
        kind: form.kind, productName, nameKey: foodNameKey(productName),
        ...(form.brand.trim() ? { brand: form.brand.trim() } : {}), ...(form.target.trim() ? { target: form.target.trim() } : {}),
        ...Object.fromEntries(Object.entries(values).filter(([, value]) => value != null)),
        kcalPerKg: kcal, ...(estimated != null ? { kcalEstimated: estimated } : {}),
        ...(perPiece != null ? { gramsPerPiece: perPiece } : {}),
        toxic: false, createdBy: user.uid, createdAt: serverTimestamp(),
      })
      complete(ref.id, { kind: form.kind, kcalPerKg: kcal, kcalEstimated: estimated })
    } catch (e) { setError(friendlyError(e)) } finally { lock.current = false; setBusy(false) }
  }
  const kcalLine = kcal ?? estimated
  const savedDog = dogs.find(dog => dog.id === dogId)
  const savedEnergy = saved ? saved.kcalPerKg ?? saved.kcalEstimated : null
  return <AppLayout title={editId ? '제품 수치 고치기' : '성분표 촬영'}>
    <ErrorText message={error || dogsError} />
    {edited ? <Card tone="sky">
      <h2>제품 숫자를 고쳤어요</h2>
      <p className="small">이 제품으로 남긴 지난 기록의 열량도 새 숫자로 다시 계산돼요.</p>
      <div className="row">
        <LinkButton to={dogId ? `/today?${new URLSearchParams({ dog: dogId })}` : '/today'}>오늘 보기</LinkButton>
        <LinkButton variant="secondary" to={dogId ? `/foods/manage?${new URLSearchParams({ dog: dogId })}` : '/foods/manage'}>음식 관리로</LinkButton>
      </div>
    </Card> : editId && !editReady ? null : saved ? <Card tone="sky">
      <h2>제품을 등록했어요</h2>
      {dogs.length > 1 && <Field label="기록할 강아지"><select value={dogId} onChange={e => setChosenDog(e.target.value)}>{dogs.map(dog => <option key={dog.id} value={dog.id}>{dog.name}</option>)}</select></Field>}
      {savedDog && saved.kind === 'feed' && savedEnergy != null && <GramsLine kcalPerDay={dailyKcalDetail(savedDog).kcal} kcalPerKg={savedEnergy} estimated={saved.kcalPerKg == null} />}
      <div className="row">
        {dogId ? <LinkButton to={`/records/new?${new URLSearchParams({ dog: dogId, food: saved.id })}`}>바로 기록하기</LinkButton> : <LinkButton to="/dogs/new">{dogsLoading ? '강아지 확인 중…' : '강아지 등록하기'}</LinkButton>}
        <LinkButton variant="secondary" to={dogId ? `/today?${new URLSearchParams({ dog: dogId })}` : '/today'}>등록만 하고 끝</LinkButton>
      </div>
      <p className="small">숫자가 봉투와 다른가요? <Link className="link" to={`/foods/scan?${new URLSearchParams({ edit: saved.id, ...(dogId ? { dog: dogId } : {}) })}`}>제품 수치 고치기</Link></p>
    </Card> : <>
      <div className="cols">
      <Card>
        {/* 브라우저 기본 「파일 선택」 버튼은 숨기고, 영역 전체를 누르는 곳으로 쓴다. 입력칸은 그대로 있어서 키보드·화면낭독기로도 된다 */}
        <label className="drop" aria-disabled={busy}>
          <img className="art" src={dogLabel} alt="" width="440" height="380" />
          <span>{editId ? '성분표를 처음부터 다시 읽으려면 다시 찍어 주세요' : '사료·간식 포장의 성분표 사진'}</span>
          <span className="drop-cta">{source === 'camera' ? '성분표 찍기' : '사진 고르기'}</span>
          <input className="sr-only" key={source} type="file" accept="image/*" capture={source === 'camera' ? 'environment' : undefined} disabled={busy} onChange={e => { void scan(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <p className="small" style={{ textAlign: 'center' }}>{source === 'camera' ? <Link className="link" to={`?${sourceQuery('upload')}`}>갤러리에서 고르기</Link> : <Link className="link" to={`?${sourceQuery('camera')}`}>카메라로 찍기</Link>}</p>
        {busy && <div className="reading" role="status"><p>성분표를 읽는 중이에요… 3~8초 걸려요.</p><div className="reading-bar" /></div>}
        {preview && <img className="label-preview" src={preview} alt="선택한 성분표" />}
      </Card>
      <Card tone="butter">
        <h2>이렇게 찍어 주세요</h2>
        <ol className="tips">
          <li><span><b>표가 다 들어오게</b><br /><span className="small">「등록성분량」 표의 네 귀퉁이가 화면 안에 있어야 해요.</span></span></li>
          <li><span><b>밝은 곳에서</b><br /><span className="small">그림자나 반사가 숫자를 가리지 않게요.</span></span></li>
          <li><span><b>가까이서 반듯하게</b><br /><span className="small">숫자가 또렷하게 보일 만큼 가까이요.</span></span></li>
        </ol>
        <p className="small">🔒 사진은 저장하지 않아요. 숫자를 읽고 바로 버려요.</p>
        {!editId && <p className="small">이미 등록된 제품을 성분 조건으로 보고 싶다면 <Link className="link" to={`/foods/find${params.get('dog') ? `?${new URLSearchParams({ dog: params.get('dog')! })}` : ''}`}>조건으로 찾기</Link></p>}
      </Card>
      </div>
      {result && form && <Card>
        {!result.readable && <p className="error-text" role="alert">잘 안 읽혔어요. 다시 찍어 주세요. 읽은 칸은 아래에 있어요.</p>}
        {existing.length > 0 && <div className="stack" style={{ gap: 8 }}>
          <h2>이미 등록된 제품이에요 — 이 값 쓸까요?</h2>
          {existing.slice(0, 3).map(food => <div className="existing-food-row" key={food.foodId}>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => complete(food.foodId, food)} className="break">{food.productName} · {food.kcalPerKg ?? food.kcalEstimated ?? '열량 모름'}{(food.kcalPerKg ?? food.kcalEstimated) != null && ' kcal/kg'}{food.kcalPerKg == null && food.kcalEstimated != null && ' (추정)'}</Button>
            <Button type="button" variant="danger" aria-label={`${food.productName} 숨기기`} disabled={busy} onClick={() => setPendingDelete(food)}>숨기기</Button>
          </div>)}
          {pendingDelete && <div className="stack" role="group" aria-label="기존 제품 숨기기 확인">
            <p className="break"><b>{pendingDelete.productName}</b>을 내 목록에서 숨길까요? 다른 사용자에게는 그대로 보이고, 기존 급여 기록도 유지돼요.</p>
            <div className="row"><Button type="button" variant="danger" disabled={busy} onClick={() => void hideExisting()}>숨기기 확인</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => setPendingDelete(null)}>취소</Button></div>
          </div>}
        </div>}
        <h2>{editId ? '숫자를 고쳐 주세요' : '읽은 숫자를 확인해 주세요'}</h2>
        <p className="muted small">봉투와 다른 곳이 있으면 고칠 수 있어요.</p>
        <form onSubmit={save}><fieldset className="stack" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
          <Field label="제품 이름"><input required value={form.productName} onChange={e => setForm({ ...form, productName: e.target.value })} /></Field>
          <Field label="브랜드"><input value={form.brand} onChange={e => setForm({ ...form, brand: e.target.value })} /></Field>
          <Field label="대상"><input value={form.target} onChange={e => setForm({ ...form, target: e.target.value })} /></Field>
          <Field label="종류"><select required value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}><option value="">선택해 주세요</option><option value="feed">사료</option><option value="treat">간식</option></select></Field>
          <div className="grid2">{Object.entries(nutrients).map(([key, label]) => <Field key={key} label={`${label} (%)`}><input type="number" inputMode="decimal" min="0" max="100" step="any" value={form[key as Nutrient]} onChange={e => setForm({ ...form, [key]: e.target.value })} /></Field>)}</div>
          <Field label="열량 (kcal/kg)" hint={result.kcalUnitNote ? `봉투 표기: ${result.kcalUnitNote}` : '봉투에 없으면 비워 두세요. 성분으로 추정해요'}><input type="number" inputMode="decimal" min="0.000001" step="any" value={form.kcalPerKg} onChange={e => setForm({ ...form, kcalPerKg: e.target.value })} /></Field>
          {form.kind === 'treat' && <Field label="1개 무게 (g, 선택)" hint="간식을 「개」로 기록할 때 g 으로 바꾸는 데 써요. 봉투에 적힌 값이나 직접 잰 값"><input type="number" inputMode="decimal" min="0.1" max="500" step="any" value={form.gramsPerPiece} onChange={e => setForm({ ...form, gramsPerPiece: e.target.value })} /></Field>}
          <Card tone="butter">
            <p className="num"><b>{kcalLine == null ? '열량 모름' : `${kcalLine} kcal/kg`}</b> {kcal == null && estimated != null && <Badge>추정</Badge>}</p>
            {kcal == null && estimated != null && <p><EstimateNote /></p>}
            <p className="muted small num">탄수화물 추정: {carb == null ? '모름' : `${carb}%`} · 칼슘: {result.calcium == null ? '모름' : `${result.calcium}%`} · 인: {result.phosphorus == null ? '모름' : `${result.phosphorus}%`}</p>
          </Card>
          <Button type="submit" block>{busy ? '저장 중…' : editId ? '고친 숫자 저장' : '제품 저장'}</Button>
        </fieldset></form>
      </Card>}
    </>}
  </AppLayout>
}
