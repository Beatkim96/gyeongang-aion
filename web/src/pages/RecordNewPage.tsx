import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { collection, doc, getDoc, getDocs, getDocsFromCache, query, type QueryDocumentSnapshot, serverTimestamp, setDoc, Timestamp, where } from 'firebase/firestore'
import { dailyKcalDetail } from '@shared/nutrition'
import { findToxic, foodKeyRange, foodNameKey, foodNameTokens, toxicById, type Food } from '@shared'
import { HUMAN_CATEGORIES, HUMAN_FOODS, humanKcalPerKg, isExampleHumanFood, type HumanCategory, type HumanFood } from '@shared/humanFoods'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { shouldSendToRegister, useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import { reportQueuedFailure } from '../lib/queuedFailure'
import AppLayout from '../components/AppLayout'
import { Badge, Button, Card, ErrorText, Field, Loading, Segmented } from '../components/ui'
import FoodWarning from '../components/FoodWarning'
import FoodIcon from '../components/FoodIcon'
import { withoutHidden } from '../lib/hiddenFoods'
import { useSavedFoods } from '../lib/savedFoods'
import { searchFoods } from '../lib/foodSearch'
import { gramsToUnits, unitsToGrams, useScoop, validScoopGrams } from '../lib/scoops'
import GramsLine from '../components/GramsLine'
import { MIN_GRAMS, parseAmount } from '../lib/amount'
import EstimateNote from '../components/EstimateNote'
import { OfficialBadges, PRESCRIPTION_LINE, SourceLink } from '../components/OfficialMark'
import dogMagnifier from '../assets/3d/dog_magnifier.webp'
import dogNotebook from '../assets/3d/dog_notebook.webp'

type Product = Food & { id: string }
// 주소로 넘어온 양(g)·개수 — 숫자가 아니거나 범위 밖이면 무시한다
const gramsParam = (raw: string | null) => { const n = raw == null || raw.trim() === '' ? NaN : Number(raw); return Number.isFinite(n) && n > 0 && n <= 5000 ? String(n) : '' }
const piecesParam = (raw: string | null) => { const n = raw == null || raw.trim() === '' ? NaN : Number(raw); return Number.isFinite(n) && n > 0 && n <= 100 ? String(n) : '' }
export default function RecordNewPage() {
  const { user } = useAuth()
  const { dogs, loading, stalled, offline, offlineBanner, error: dogsError } = useDogs()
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
  // 마지막에 숟가락으로 줬으면 scoops 가 온다 (2026-11-16 인터뷰 근거 기능 2, 개수와 같은 범위) — 숟가락 무게가 없으면 아래에서 g 으로 되돌린다
  const startScoops = startPieces ? '' : piecesParam(params.get('scoops'))
  const [unit, setUnit] = useState<'g' | 'piece' | 'scoop'>(startPieces ? 'piece' : startScoops ? 'scoop' : 'g')
  const [amount, setAmount] = useState(() => startPieces || startScoops || gramsParam(params.get('amount')))
  // 숟가락 무게를 아직 안 쟀을 때 그 자리에서 펼치는 칸
  const [scoopSetup, setScoopSetup] = useState(false)
  const [scoopInput, setScoopInput] = useState('')
  const [scoopError, setScoopError] = useState('')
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
  // 「자주 주는 것」에서 온 사람 음식 문서 (2026-11-29 점검 B3) — 이름을 안 바꾸면 그 문서·열량을 그대로 쓴다.
  // 예전엔 이름만 채우고 목록 품목을 안 살려서 「열량 모름」인 같은 이름 문서가 하나 더 생겼다
  const [presetHuman, setPresetHuman] = useState<{ id: string; name: string; kcalPerKg: number | null } | null>(null)
  useEffect(() => {
    let active = true
    setSelected(null); setSelecting(Boolean(preselectedId))
    if (preselectedId) getDoc(doc(db, 'foods', preselectedId)).then(snap => {
      if (!active) return
      if (!snap.exists()) throw new Error('등록된 음식을 찾을 수 없어요.')
      const food = snap.data() as Food
      if (food.kind === 'human') {
        setName(food.productName); setTab('human')
        setPresetHuman({ id: snap.id, name: food.productName, kcalPerKg: food.kcalPerKg ?? null })
        // 목록 품목과 이름·열량이 같으면 그 품목도 살린다 (위험 식품 연결 · humanFoodId)
        setHumanItem(HUMAN_FOODS.find(f => f.name === food.productName && humanKcalPerKg(f) === (food.kcalPerKg ?? null)) ?? null)
      }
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
        // 이름 첫머리 + 중간 낱말(「덴티」) 두 갈래 — lib/foodSearch.ts (2026-11-25)
        const found = await searchFoods(search)
        if (active) { setResults(found); setSearched(true) }
      } catch (e) { if (active) setError(friendlyError(e)) } finally { if (active) setSearching(false) }
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [search])
  const { hiddenIds } = useSavedFoods()
  // 검색 결과에서 내가 숨긴 제품만 뺀다 (공용 목록은 그대로 — 다른 사용자에게는 보인다)
  const shown = withoutHidden(results, hiddenIds, f => f.id)
  const perPiece = tab === 'product' ? selected?.gramsPerPiece : undefined
  const scoop = useScoop(dogId, tab === 'product' ? selected?.id : null)
  const perScoop = scoop.grams ?? undefined
  const perUnit = unit === 'piece' ? perPiece : unit === 'scoop' ? perScoop : undefined
  const byPiece = unit === 'piece' && perPiece != null
  const byScoop = unit === 'scoop' && perScoop != null
  const byUnit = perUnit != null
  const entered = parseAmount(amount)
  const grams = byUnit ? unitsToGrams(entered, perUnit) : entered
  const validAmount = amount.trim() !== '' && Number.isFinite(entered) && entered > 0 && (!byUnit || entered <= 100) && grams >= MIN_GRAMS && grams <= 5000
  // 숟가락으로 왔는데 그 제품에 숟가락 무게가 없으면(다른 강아지·처음 보는 제품) g 으로 되돌린다
  // (제품을 아직 안 골랐을 때도 grams 가 null 이라 selected 를 같이 본다 — 「자주 주는 것」에서 온 제품은 조금 뒤에 읽힌다)
  useEffect(() => { if (unit === 'scoop' && selected && scoop.grams === null) { setUnit('g'); setAmount(gramsParam(params.get('amount'))) } }, [scoop.grams, selected?.id])
  function choose(food: Product) {
    setSelected(food)
    setScoopSetup(false)
    // 다른 제품으로 바꾸면 g 으로 — 개수·숟가락 수를 g 으로 잘못 읽지 않게 칸을 비운다 (1개 무게·숟가락 무게는 제품마다 다르다)
    if (unit !== 'g' && food.id !== selected?.id) { setUnit('g'); setAmount('') }
  }
  function changeUnit(next: 'g' | 'piece' | 'scoop') {
    if (next === unit) return
    const nextPer = next === 'piece' ? perPiece : next === 'scoop' ? perScoop : undefined
    // 숟가락 무게를 아직 안 쟀으면 그 자리에서 재는 칸을 연다 — 단위는 잰 뒤에 바뀐다
    if (next === 'scoop' && nextPer == null) { setScoopSetup(true); setScoopError(''); return }
    if (next !== 'g' && nextPer == null) return
    // 적어 둔 숫자는 새 단위로 바꿔서 남긴다
    if (validAmount) setAmount(String(nextPer != null ? gramsToUnits(grams, nextPer) : grams))
    setUnit(next)
  }
  async function saveScoop() {
    if (!user) return
    const g = Number(scoopInput)
    if (!validScoopGrams(g)) { setScoopError('0.1~500 g 사이로 적어 주세요.'); return }
    try {
      await scoop.save(g, user.uid)
      if (validAmount) setAmount(String(gramsToUnits(grams, g)))
      setUnit('scoop'); setScoopSetup(false); setScoopInput(''); setScoopError('')
    } catch (e) { setScoopError(friendlyError(e)) }
  }
  // 위험 식품 목록은 사람 음식에만 댄다. 사료·간식 제품명에 대면 「포도씨유」「초코 맛」 같은 이름이 독성으로 걸린다
  // 목록에서 고른 품목이 위험 식품에 연결돼 있으면 그 경고를 먼저 (이름 대조보다 확실하다)
  const warning = tab === 'human' ? toxicById(humanItem?.toxicId) ?? findToxic(name) : null
  const usePreset = tab === 'human' && presetHuman != null && name.trim() === presetHuman.name
  const energy = tab === 'human' ? (humanItem ? humanKcalPerKg(humanItem) : usePreset ? presetHuman!.kcalPerKg : null) : selected?.kcalPerKg ?? selected?.kcalEstimated
  function pickHuman(item: HumanFood) { setHumanItem(item); setName(item.name); setError('') }
  function notInList() { setHumanItem(null); setName(''); nameInput.current?.focus() }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!user || !dog || !validAmount || lock.current || (tab === 'product' ? !selected : !name.trim())) return
    lock.current = true; setBusy(true); setError('')
    try {
      let foodId = selected?.id
      // 연결이 끊겼으면 쓰기를 기다리지 않는다 — Firestore 가 이 기기(오프라인 캐시)에 대기열로 두었다가 연결되면 올린다.
      // 기다리면 「저장 중…」에서 영영 안 끝났다. 홈 기록 줄에 「연결되면 올라가요」가 붙는다 (2026-11-29 진기 B1)
      // 대기열 기록의 시각은 이 기기 시계로 — 서버 시각(serverTimestamp)은 올라갈 때까지 비어 있어서 홈의 「오늘 기록」 조회(at >= 오늘 0시)에 안 잡혔다 (규칙은 10분 앞선 시각부터 7일 전 기록까지 받는다. 거절되면 화면 위에 알린다 — lib/queuedFailure.ts)
      const queued = offlineBanner || navigator.onLine === false
      const writes: Promise<unknown>[] = []
      if (tab === 'human' && usePreset && (!humanItem || humanKcalPerKg(humanItem) === presetHuman!.kcalPerKg)) foodId = presetHuman!.id
      else if (tab === 'human') {
        const productName = name.trim()
        const key = foodNameKey(productName)
        if (humanFood.current?.key === `${key}|${humanItem?.id ?? ''}`) foodId = humanFood.current.id
        else {
          // 끊겼으면 캐시에서만 찾는다 (서버를 기다리면 안 끝난다). 못 찾으면 새 문서 — 연결되면 같이 올라간다
          const sameName = query(collection(db, 'foods'), where('nameKey', '==', key))
          const snap = queued ? await getDocsFromCache(sameName).catch(() => ({ docs: [] as QueryDocumentSnapshot[] })) : await getDocs(sameName)
          // 목록 품목이면 같은 열량이 적힌 문서만 다시 쓴다 (예전에 열량 없이 만든 같은 이름 문서는 남의 것이라 고칠 수 없다)
          const kcalPerKg = humanItem ? humanKcalPerKg(humanItem) : null
          foodId = snap.docs.find(item => item.data().kind === 'human' && (item.data().kcalPerKg ?? null) === kcalPerKg)?.id
          if (!foodId) {
            const ref = doc(collection(db, 'foods'))
            writes.push(setDoc(ref, { kind: 'human', productName, nameKey: key, nameTokens: foodNameTokens(productName), kcalPerKg, toxic: (warning ?? findToxic(productName))?.level === 'toxic', createdBy: user.uid, createdAt: serverTimestamp() }))
            if (!queued) await writes[writes.length - 1]
            foodId = ref.id
          }
          humanFood.current = { key: `${key}|${humanItem?.id ?? ''}`, id: foodId }
        }
      }
      const recordRef = doc(collection(db, 'dogs', dogId, 'records'))
      writes.push(setDoc(recordRef, { by: user.uid, foodId, amountG: grams, ...(byPiece ? { pieces: entered } : {}), ...(byScoop ? { scoops: entered } : {}),...(tab === 'human' && humanItem ? { humanFoodId: humanItem.id } : {}), at: queued ? Timestamp.now() : serverTimestamp() }))
      if (queued) writes.forEach(w => w.catch(e => { console.error('대기열 기록 실패', e); reportQueuedFailure() }))
      else await Promise.all(writes)
      // recorded: 홈이 「첫 기록이면 알람 켤까요?」를 띄울지 보는 표시 (components/ReminderPrompt.tsx, 2026-11-25)
      navigate(`/today?${new URLSearchParams({ dog: dogId })}`, { replace: true, state: { recorded: true } })
    } catch (e) { setError(friendlyError(e)) } finally { lock.current = false; setBusy(false) }
  }
  if (loading) return <AppLayout title="기록 추가"><Loading slow={stalled} /></AppLayout>
  if (dogsError) return <AppLayout title="기록 추가"><ErrorText message={dogsError} /></AppLayout>
  // 등록 화면으로는 서버가 「0마리」라고 확인해 준 때만 (2026-11-29 점검 B1)
  if (!dog) return shouldSendToRegister({ dogs, loading, offline, error: dogsError }) ? <Navigate to="/dogs/new" replace /> : <AppLayout title="기록 추가" offline><Card><p className="muted">이 기기에 저장된 강아지 정보가 아직 없어요. 연결되면 바로 불러와요.</p></Card></AppLayout>
  const unitKcal = energy == null ? null : Math.round(grams / 1000 * energy)
  return <AppLayout title={`${dog.name} · 기록 추가`} pet={dogNotebook} offline={offlineBanner}>
    <div className="stack rec">
    <p className="muted small lead">무엇을 얼마나 줬는지 적으면 열량을 계산해요.</p>
    <ErrorText message={error} />
    {slow && <p role="status" className="small">저장이 오래 걸리고 있어요. 인터넷 연결을 확인해 주세요. 연결되면 이어서 저장되니, 이 화면을 닫지 말고 기다려 주세요.</p>}
    <Segmented label="음식 종류" value={tab} disabled={busy} onChange={value => { setTab(value); setError('') }} options={[{ value: 'product', label: '사료·간식' }, { value: 'human', label: '사람 음식' }]} />
    <div className="cols">
    <Card><form className="stack" onSubmit={save}><fieldset className="stack" disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
      {tab === 'product' ? <>
        <Field label="제품 검색" hint="이름 중 한 낱말을 2글자 이상 적어 주세요">
          <span className="search-wrap"><SearchIcon /><input value={search} onChange={e => { setSearch(e.target.value); setError('') }} /></span>
        </Field>
        {(searching || selecting) && <Loading />}
        {/* aria-label: 버튼 이름은 제품 이름만 — 옆의 열량 글자가 이름에 섞이지 않게 */}
        {shown.length > 0 && <div className={`pick food-search-results ${shown.length > 5 ? 'food-search-scroll' : ''}`} role="region" aria-label="음식 검색 결과" tabIndex={shown.length > 5 ? 0 : undefined}>{shown.map(food => <button type="button" aria-label={food.productName} aria-pressed={selected?.id === food.id} key={food.id} onClick={() => choose(food)}><FoodIcon kind={food.kind} name={food.productName} size={36} /><span className="break">{food.productName} <OfficialBadges food={food} /></span><small className="num">{(food.kcalPerKg ?? food.kcalEstimated) == null ? '열량 정보 없음' : `${food.kcalPerKg ?? food.kcalEstimated} kcal/kg`}</small></button>)}</div>}
        {searched && shown.length === 0 && <div className="no-result"><p>검색 결과가 없어요.</p><Link className="btn btn-secondary" to={`/foods/scan?${new URLSearchParams({ from: 'record', dog: dogId })}`}>성분표를 찍어서 등록</Link></div>}
        {!searched && !selected && <p className="small muted rec-scan-hint">찾는 제품이 없나요? <Link className="link link-tap" to={`/foods/scan?${new URLSearchParams({ from: 'record', dog: dogId })}`}>성분표 찍으러 가기</Link></p>}
        {selected && <div className="picked">
          {/* 11/16 개편: 검색 결과에 이미 강조돼 보이면 이름을 또 적지 않는다 (폰에서 긴 이름이 두 번 나와 양 입력이 밀렸다). 비교 화면에서 바로 온 경우처럼 결과 목록이 없을 때만 */}
          {!shown.some(f => f.id === selected.id) && <p className="break">선택한 제품: <b>{selected.productName}</b> <OfficialBadges food={selected} /></p>}
          <SourceLink food={selected} />
          {/* 처방식 — 권장 열량은 건강한 개 기준이라 「이 제품으로만 채우면」 줄 대신 이 한 줄 (2026-10-28 기능 3차 5) */}
          {selected.prescription === true && <p className="small" data-testid="prescription-line">{PRESCRIPTION_LINE}</p>}
        </div>}
      </> : <>
        <div className="stack" style={{ gap: 8 }} role="group" aria-label="사람 음식 목록">
          <div className="chips" role="group" aria-label="음식 종류">{HUMAN_CATEGORIES.filter(c => HUMAN_FOODS.some(f => f.category === c)).map(c => <button type="button" key={c} aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>{c}</button>)}</div>
          {/* 11/16 진기: 고르면 목록을 접고 고른 것만 — 양 입력이 바로 아래로 온다. 「다른 음식 고르기」로 다시 펼친다 */}
          {category && <div className="pick" role="region" aria-label="품목">{HUMAN_FOODS.filter(f => f.category === category && (!humanItem || humanItem.category !== category || f.id === humanItem.id)).map(f => <button type="button" key={f.id} aria-label={f.name} aria-pressed={humanItem?.id === f.id} onClick={() => pickHuman(f)}><FoodIcon kind="human" name={f.name} size={36} /><span className="break">{f.name} {f.toxicId && <Badge tone={toxicById(f.toxicId)!.level}>{toxicById(f.toxicId)!.level === 'toxic' ? '독성' : '주의'}</Badge>}</span><small className="num">{f.kcalPer100g == null ? '열량 모름' : `${f.kcalPer100g} kcal/100g`}</small></button>)}{humanItem && humanItem.category === category && <button type="button" className="link-btn pick-again" onClick={() => setHumanItem(null)}>다른 음식 고르기</button>}</div>}
          {humanItem && <p className="muted small">열량 출처: {humanItem.source.title}{isExampleHumanFood(humanItem) ? '' : ` · ${humanItem.source.itemName ?? '항목 없음'} (${humanItem.source.version})`}{humanItem.note ? ` — ${humanItem.note}` : ''}</p>}
          <p className="small"><button type="button" className="link-btn" onClick={notInList}>목록에 없어요</button> — 아래에 이름을 직접 적어 주세요</p>
        </div>
        <Field label="음식 이름" hint="위험 식품 목록을 먼저 확인해요"><input ref={nameInput} required value={name} onChange={e => { setName(e.target.value); if (humanItem && e.target.value !== humanItem.name) setHumanItem(null) }} /></Field>
        <FoodWarning name={name} toxic={warning} recording />
        <p className="small"><Link className="link" to="/foods/toxic">위험 식품 목록 보기</Link></p>
      </>}
      {perPiece != null && <span className="small muted">이 제품은 1개 {perPiece} g 이에요. 단위를 고를 수 있어요</span>}
      {perScoop != null && tab === 'product' && <span className="small muted num">우리 집 숟가락 1번 = {perScoop} g · <button type="button" className="link-btn" onClick={() => { setScoopSetup(true); setScoopInput(String(perScoop)); setScoopError('') }}>다시 재기</button></span>}
      {/* 양은 큰 숫자로, 제품을 고르면 오른쪽에 g/개/숟가락 (개는 1개 무게가 있는 제품만 · 숟가락은 처음 고를 때 무게를 잰다 — 2026-11-16 인터뷰 근거 기능 2) */}
      <div className={tab === 'product' && selected ? 'amount-row amount' : 'amount'}>
        <Field label={byPiece ? '준 양 (개)' : byScoop ? '준 양 (숟가락)' : '준 양 (g)'} error={amount.trim() !== '' && !validAmount ? (Number.isNaN(entered) ? '숫자로 적어 주세요. 소수점은 1.5 처럼 적어요' : byUnit && entered > 100 ? `100${byPiece ? '개' : '숟가락'}까지 적을 수 있어요` : `${MIN_GRAMS} g 이상 5000 g 이하로 적어 주세요`) : undefined} hint={byUnit ? (validAmount ? `${grams} g 으로 기록해요 · 저장한 시각으로 기록해요` : `100${byPiece ? '개' : '숟가락'}까지 적을 수 있어요`) : '저장한 시각으로 기록해요'}><input required type="text" inputMode="decimal" autoComplete="off" value={amount} onChange={e => setAmount(e.target.value)} /></Field>
        {tab === 'product' && selected && <Segmented label="단위" value={byPiece ? 'piece' : byScoop ? 'scoop' : 'g'} disabled={busy} onChange={changeUnit} options={[{ value: 'g', label: 'g' }, ...(perPiece != null ? [{ value: 'piece' as const, label: '개' }] : []), { value: 'scoop' as const, label: '숟가락' }]} />}
      </div>
      {scoopSetup && tab === 'product' && selected && <div className="scoop-setup stack" role="group" aria-label="숟가락 무게 재기">
        <p className="small"><b>우리 집 숟가락 1번은 몇 g?</b> 그릇을 체중계에 올려 0으로 맞춘 뒤, 이 제품을 한 번 떠 담아 잰 값을 적어 주세요. 한 번만 재면 가족 모두 숟가락으로 기록할 수 있어요.</p>
        <div className="scoop-setup-row">
          <Field label="숟가락 1번 (g)"><input type="number" inputMode="decimal" min={0.1} max={500} step="any" value={scoopInput} onChange={e => setScoopInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void saveScoop() } }} /></Field>
          <Button type="button" variant="secondary" onClick={saveScoop}>저장</Button>
          <button type="button" className="link-btn" onClick={() => setScoopSetup(false)}>닫기</button>
        </div>
        <ErrorText message={scoopError} />
      </div>}
      {!(warning && tab === 'human') && <p className="estimate num">{energy == null ? (tab === 'human' ? (humanItem ? '이 품목은 식품성분표에 열량 항목이 없어요. 양만 기록돼요.' : '목록에 없는 사람 음식은 열량을 계산하지 않아요. 무엇을 얼마나 줬는지만 남겨요.') : selected ? '이 제품은 열량 정보가 없어요. 양만 기록돼요.' : '제품을 고르면 열량을 계산해요.') : validAmount ? <b>약 {unitKcal} kcal</b> : '준 양을 입력해 주세요'} {tab === 'product' && energy != null && selected?.kcalPerKg == null && <><Badge>추정</Badge> <EstimateNote /></>}</p>}
      {tab === 'product' && selected && selected.kind === 'feed' && selected.prescription !== true && !dog.vetPlan && energy != null && <GramsLine kcalPerDay={dailyKcalDetail(dog).kcal} kcalPerKg={energy} estimated={selected.kcalPerKg == null} />}
      <Button type="submit" block variant={warning?.level === 'toxic' ? 'danger' : 'primary'} disabled={!validAmount || (tab === 'human' ? !name.trim() : !selected) || selecting}>{busy ? '저장 중…' : warning ? '그래도 기록하기' : '기록 저장'}</Button>
    </fieldset></form></Card>
    <Card tone="sky" className="side-art">
      <img className="art" src={dogMagnifier} alt="" width="385" height="440" />
      <h2>찾는 제품이 없나요?</h2>
      <p className="small">성분표를 한 번 찍어 두면 다음부터는 이름만 검색하면 돼요.</p>
      <Link className="btn btn-secondary" to={`/foods/scan?${new URLSearchParams({ from: 'record', dog: dogId })}`}>성분표 찍으러 가기</Link>
    </Card>
    </div>
    </div>
  </AppLayout>
}

/** 검색칸 안의 돋보기 — 장식이라 읽어 주지 않는다 */
function SearchIcon() {
  return <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
}
