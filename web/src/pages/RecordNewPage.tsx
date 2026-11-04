import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, where } from 'firebase/firestore'
import { dailyKcalDetail } from '@shared/nutrition'
import { findToxic, foodKeyRange, foodNameKey, toxicById, type Food } from '@shared'
import { HUMAN_CATEGORIES, HUMAN_FOODS, humanKcalPerKg, isExampleHumanFood, type HumanCategory, type HumanFood } from '@shared/humanFoods'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import AppLayout from '../components/AppLayout'
import { Badge, Button, Card, ErrorText, Field, Loading, Segmented } from '../components/ui'
import FoodWarning from '../components/FoodWarning'
import { withoutHidden } from '../lib/hiddenFoods'
import { useSavedFoods } from '../lib/savedFoods'
import GramsLine from '../components/GramsLine'
import EstimateNote from '../components/EstimateNote'
import { OfficialBadges, PRESCRIPTION_LINE, SourceLink } from '../components/OfficialMark'
import dogMagnifier from '../assets/3d/dog_magnifier.webp'

type Product = Food & { id: string }
// 주소로 넘어온 양(g)·개수 — 숫자가 아니거나 범위 밖이면 무시한다
const gramsParam = (raw: string | null) => { const n = raw == null || raw.trim() === '' ? NaN : Number(raw); return Number.isFinite(n) && n > 0 && n <= 5000 ? String(n) : '' }
const piecesParam = (raw: string | null) => { const n = raw == null || raw.trim() === '' ? NaN : Number(raw); return Number.isFinite(n) && n > 0 && n <= 100 ? String(n) : '' }
/** 개수 × 1개 무게 → g. 3 × 4.7 이 14.100000000000001 이 되지 않게 소수 둘째 자리로 */
const piecesToGrams = (pieces: number, perPiece: number) => Math.round(pieces * perPiece * 100) / 100
export default function RecordNewPage() {
  const { user } = useAuth()
  const { dogs, loading, error: dogsError } = useDogs()
  const [params] = useSearchParams()
  const preselectedId = params.get('food')
  const dog = dogs.find(item => item.id === params.get('dog')) ?? dogs[0]
  const dogId = dog?.id ?? ''
  const navigate = useNavigate()
  const [tab, setTab] = useState<'product' | 'human'>('product')
  // ?q= — 「숫자로 비교」의 「기록하기」가 공식 제품 문서가 없을 때 제품 이름을 넘긴다 (2026-10-30 기능 4차 E)
  const [search, setSearch] = useState(() => params.get('q')?.slice(0, 100) ?? '')
  const [results, setResults] = useState<Product[]>([])
  const [searched, setSearched] = useState(false)
  const [searching, setSearching] = useState(false)
  const [selected, setSelected] = useState<Product | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [name, setName] = useState('')
  // 사람 음식 목록(2026-10-30 기능 4차 D): 카테고리 → 품목. 고르면 이름이 채워지고 성분표 열량으로 kcal 를 계산한다. 이름을 고치면 고른 품목은 풀린다
  const [category, setCategory] = useState<HumanCategory | null>(null)
  const [humanItem, setHumanItem] = useState<HumanFood | null>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  // 오늘 화면의 「자주 주는 것」에서 온 양. 처음 한 번만 채우고, 숫자가 아니거나 0 이하·5000 초과면 무시한다
  // 마지막에 「개」로 줬으면 pieces 도 같이 온다 → 제품에 1개 무게가 있으면 개로 시작 (2026-10-27 기능 2차 D)
  const startPieces = piecesParam(params.get('pieces'))
  const [unit, setUnit] = useState<'g' | 'piece'>(startPieces ? 'piece' : 'g')
  const [amount, setAmount] = useState(() => startPieces || gramsParam(params.get('amount')))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // 저장이 8초 넘게 안 끝나면 알려준다 — 연결이 끊기면 저장은 끝나지 않고, 그 상태로 닫으면 기록이 사라진다
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!busy) { setSlow(false); return }
    const t = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(t)
  }, [busy])
  const lock = useRef(false)
  // 기록 저장 재시도 시 이미 만든 사람 음식 문서를 재사용한다.
  const humanFood = useRef<{ key: string; id: string } | null>(null)
  useEffect(() => {
    let active = true
    setSelected(null); setSelecting(Boolean(preselectedId))
    if (preselectedId) getDoc(doc(db, 'foods', preselectedId)).then(snap => {
      if (!active) return
      if (!snap.exists()) throw new Error('등록된 음식을 찾을 수 없어요.')
      const food = snap.data() as Food
      if (food.kind === 'human') { setName(food.productName); setTab('human') }
      else { setSelected({ ...food, id: snap.id }); setTab('product') }
      // 개로 왔는데 제품에 1개 무게가 없으면(지워졌거나 사람 음식) g 으로 되돌린다
      if (startPieces && (food.kind === 'human' || !food.gramsPerPiece)) { setUnit('g'); setAmount(gramsParam(params.get('amount'))) }
    }).catch(e => { if (active) setError(friendlyError(e)) }).finally(() => { if (active) setSelecting(false) })
    return () => { active = false }
  }, [preselectedId])
  useEffect(() => {
    let active = true
    setResults([]); setSearched(false); setSearching(false)
    const range = foodKeyRange(search)
    if (!range) return
    setSearching(true)
    const timer = window.setTimeout(async () => {
      try {
        const snap = await getDocs(query(collection(db, 'foods'), where('nameKey', '>=', range.lo), where('nameKey', '<=', range.hi)))
        if (active) { setResults(snap.docs.map(item => ({ ...item.data() as Food, id: item.id })).filter(item => item.kind !== 'human')); setSearched(true) }
      } catch (e) { if (active) setError(friendlyError(e)) } finally { if (active) setSearching(false) }
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [search])
  const { hiddenIds } = useSavedFoods()
  // 검색 결과에서 내가 숨긴 제품만 뺀다 (공용 목록은 그대로 — 다른 사용자에게는 보인다)
  const shown = withoutHidden(results, hiddenIds, f => f.id)
  const perPiece = tab === 'product' ? selected?.gramsPerPiece : undefined
  const byPiece = unit === 'piece' && perPiece != null
  const entered = Number(amount)
  const grams = byPiece ? piecesToGrams(entered, perPiece) : entered
  const validAmount = amount.trim() !== '' && Number.isFinite(entered) && entered > 0 && (!byPiece || entered <= 100) && grams > 0 && grams <= 5000
  function choose(food: Product) {
    setSelected(food)
    // 1개 무게가 없는 제품으로 바꾸면 g 으로 — 개수를 g 으로 잘못 읽지 않게 칸을 비운다
    if (unit === 'piece' && !food.gramsPerPiece) { setUnit('g'); setAmount('') }
  }
  function changeUnit(next: 'g' | 'piece') {
    if (next === unit || perPiece == null) return
    // 적어 둔 숫자는 새 단위로 바꿔서 남긴다
    if (validAmount) setAmount(String(next === 'piece' ? Math.round(entered / perPiece * 10) / 10 : piecesToGrams(entered, perPiece)))
    setUnit(next)
  }
  // 위험 식품 목록은 사람 음식에만 댄다. 사료·간식 제품명에 대면 「포도씨유」「초코 맛」 같은 이름이 독성으로 걸린다
  // 목록에서 고른 품목이 위험 식품에 연결돼 있으면 그 경고를 먼저 (이름 대조보다 확실하다)
  const warning = tab === 'human' ? toxicById(humanItem?.toxicId) ?? findToxic(name) : null
  const energy = tab === 'human' ? (humanItem ? humanKcalPerKg(humanItem) : null) : selected?.kcalPerKg ?? selected?.kcalEstimated
  function pickHuman(item: HumanFood) { setHumanItem(item); setName(item.name); setError('') }
  function notInList() { setHumanItem(null); setName(''); nameInput.current?.focus() }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!user || !dog || !validAmount || lock.current || (tab === 'product' ? !selected : !name.trim())) return
    lock.current = true; setBusy(true); setError('')
    try {
      let foodId = selected?.id
      if (tab === 'human') {
        const productName = name.trim()
        const key = foodNameKey(productName)
        if (humanFood.current?.key === `${key}|${humanItem?.id ?? ''}`) foodId = humanFood.current.id
        else {
          const snap = await getDocs(query(collection(db, 'foods'), where('nameKey', '==', key)))
          // 목록 품목이면 같은 열량이 적힌 문서만 다시 쓴다 (예전에 열량 없이 만든 같은 이름 문서는 남의 것이라 고칠 수 없다)
          const kcalPerKg = humanItem ? humanKcalPerKg(humanItem) : null
          foodId = snap.docs.find(item => item.data().kind === 'human' && (item.data().kcalPerKg ?? null) === kcalPerKg)?.id
          if (!foodId) foodId = (await addDoc(collection(db, 'foods'), { kind: 'human', productName, nameKey: key, kcalPerKg, toxic: (warning ?? findToxic(productName))?.level === 'toxic', createdBy: user.uid, createdAt: serverTimestamp() })).id
          humanFood.current = { key: `${key}|${humanItem?.id ?? ''}`, id: foodId }
        }
      }
      await addDoc(collection(db, 'dogs', dogId, 'records'), { by: user.uid, foodId, amountG: grams, ...(byPiece ? { pieces: entered } : {}), ...(tab === 'human' && humanItem ? { humanFoodId: humanItem.id } : {}), at: serverTimestamp() })
      navigate(`/today?${new URLSearchParams({ dog: dogId })}`, { replace: true })
    } catch (e) { setError(friendlyError(e)) } finally { lock.current = false; setBusy(false) }
  }
  if (loading) return <AppLayout title="기록 추가"><Loading /></AppLayout>
  if (dogsError) return <AppLayout title="기록 추가"><ErrorText message={dogsError} /></AppLayout>
  if (!dog) return <Navigate to="/dogs/new" replace />
  const unitKcal = energy == null ? null : Math.round(grams / 1000 * energy)
  return <AppLayout title={`${dog.name} · 기록 추가`}>
    <ErrorText message={error} />
    {slow && <p role="status" className="small">저장이 오래 걸리고 있어요. 인터넷 연결을 확인해 주세요. 연결되면 이어서 저장되니, 이 화면을 닫지 말고 기다려 주세요.</p>}
    <Segmented value={tab} disabled={busy} onChange={value => { setTab(value); setError('') }} options={[{ value: 'product', label: '사료·간식' }, { value: 'human', label: '사람 음식' }]} />
    <div className="cols">
    <Card><form className="stack" onSubmit={save}><fieldset className="stack" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
      {tab === 'product' ? <>
        <Field label="제품 검색" hint="이름 앞부분을 2글자 이상 적어 주세요">
          <input value={search} onChange={e => { setSearch(e.target.value); setError('') }} />
        </Field>
        {(searching || selecting) && <Loading />}
        {/* aria-label: 버튼 이름은 제품 이름만 — 옆의 열량 글자가 이름에 섞이지 않게 */}
        {shown.length > 0 && <div className={`pick food-search-results ${shown.length > 5 ? 'food-search-scroll' : ''}`} role="region" aria-label="음식 검색 결과" tabIndex={shown.length > 5 ? 0 : undefined}>{shown.map(food => <button type="button" aria-label={food.productName} aria-pressed={selected?.id === food.id} key={food.id} onClick={() => choose(food)}><span className="break">{food.productName} <OfficialBadges food={food} /></span><small className="num">{(food.kcalPerKg ?? food.kcalEstimated) == null ? '열량 정보 없음' : `${food.kcalPerKg ?? food.kcalEstimated} kcal/kg`}</small></button>)}</div>}
        {searched && shown.length === 0 && <p>검색 결과가 없어요. <Link className="link" to={`/foods/scan?${new URLSearchParams({ from: 'record', dog: dogId })}`}>성분표를 찍어서 등록</Link></p>}
        {selected && <div className="stack" style={{ gap: 4 }}>
          <p className="break">선택한 제품: <b>{selected.productName}</b> <OfficialBadges food={selected} /></p>
          <SourceLink food={selected} />
          {/* 처방식 — 권장 열량은 건강한 개 기준이라 「이 제품으로만 채우면」 줄 대신 이 한 줄 (2026-10-28 기능 3차 5) */}
          {selected.prescription === true && <p className="small" data-testid="prescription-line">{PRESCRIPTION_LINE}</p>}
        </div>}
      </> : <>
        <div className="stack" style={{ gap: 8 }} role="group" aria-label="사람 음식 목록">
          <div className="chips" role="group" aria-label="음식 종류">{HUMAN_CATEGORIES.filter(c => HUMAN_FOODS.some(f => f.category === c)).map(c => <button type="button" key={c} aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>{c}</button>)}</div>
          {category && <div className="pick" role="region" aria-label="품목">{HUMAN_FOODS.filter(f => f.category === category).map(f => <button type="button" key={f.id} aria-label={f.name} aria-pressed={humanItem?.id === f.id} onClick={() => pickHuman(f)}><span className="break">{f.name} {f.toxicId && <Badge tone={toxicById(f.toxicId)!.level}>{toxicById(f.toxicId)!.level === 'toxic' ? '독성' : '주의'}</Badge>}</span><small className="num">{f.kcalPer100g == null ? '열량 모름' : `${f.kcalPer100g} kcal/100g`}</small></button>)}</div>}
          {humanItem && <p className="muted small">열량 출처: {humanItem.source.title}{isExampleHumanFood(humanItem) ? '' : ` · ${humanItem.source.itemName ?? '항목 없음'} (${humanItem.source.version})`}{humanItem.note ? ` — ${humanItem.note}` : ''}</p>}
          <p className="small"><button type="button" className="link-btn" onClick={notInList}>목록에 없어요</button> — 아래에 이름을 직접 적어 주세요</p>
        </div>
        <Field label="음식 이름" hint="위험 식품 목록을 먼저 확인해요"><input ref={nameInput} required value={name} onChange={e => { setName(e.target.value); if (humanItem && e.target.value !== humanItem.name) setHumanItem(null) }} /></Field>
        <FoodWarning name={name} toxic={warning} recording />
        <p className="small"><Link className="link" to="/foods/toxic">위험 식품 목록 보기</Link></p>
      </>}
      {perPiece != null && <div className="stack" style={{ gap: 6 }}>
        <span className="small muted">이 제품은 1개 {perPiece} g 이에요. 단위를 고를 수 있어요</span>
        <Segmented value={byPiece ? 'piece' : 'g'} disabled={busy} onChange={changeUnit} options={[{ value: 'g', label: 'g' }, { value: 'piece', label: '개' }]} />
      </div>}
      <Field label={byPiece ? '준 양 (개)' : '준 양 (g)'} hint={byPiece ? (validAmount ? `${grams} g 으로 기록해요 · 저장한 시각으로 기록해요` : '100개까지 적을 수 있어요') : '저장한 시각으로 기록해요'}><input required type="number" inputMode="decimal" min="0.000001" max={byPiece ? '100' : '5000'} step="any" value={amount} onChange={e => setAmount(e.target.value)} /></Field>
      {!(warning && tab === 'human') && <p className="estimate num">{energy == null ? (tab === 'human' ? (humanItem ? '이 품목은 식품성분표에 열량 항목이 없어요. 양만 기록돼요.' : '목록에 없는 사람 음식은 열량을 계산하지 않아요. 무엇을 얼마나 줬는지만 남겨요.') : selected ? '이 제품은 열량 정보가 없어요. 양만 기록돼요.' : '제품을 고르면 열량을 계산해요.') : validAmount ? <b>약 {unitKcal} kcal</b> : '준 양을 입력해 주세요'} {tab === 'product' && energy != null && selected?.kcalPerKg == null && <><Badge>추정</Badge> <EstimateNote /></>}</p>}
      {tab === 'product' && selected && selected.kind === 'feed' && selected.prescription !== true && energy != null && <GramsLine kcalPerDay={dailyKcalDetail(dog).kcal} kcalPerKg={energy} estimated={selected.kcalPerKg == null} />}
      <Button type="submit" block variant={warning?.level === 'toxic' ? 'danger' : 'primary'} disabled={!validAmount || (tab === 'human' ? !name.trim() : !selected) || selecting}>{busy ? '저장 중…' : warning ? '그래도 기록하기' : '기록 저장'}</Button>
    </fieldset></form></Card>
    <Card tone="sky" className="side-art">
      <img className="art" src={dogMagnifier} alt="" width="385" height="440" />
      <h2>찾는 제품이 없나요?</h2>
      <p className="small">성분표를 한 번 찍어 두면 다음부터는 이름만 검색하면 돼요.</p>
      <Link className="btn btn-secondary" to={`/foods/scan?${new URLSearchParams({ from: 'record', dog: dogId })}`}>성분표 찍으러 가기</Link>
    </Card>
    </div>
  </AppLayout>
}
