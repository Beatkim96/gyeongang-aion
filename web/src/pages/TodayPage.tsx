// 홈 「우리 강아지」 (2026-11-04 개편 — docs/superpowers/specs/2026-11-04-ui-overhaul-design.md 2절).
// 인사 → 강아지 카드 → 사료통(먹은 열량 / 권장) + 「식사 기록하기」 → 오늘 준 것 · 자주 주는 것 · 산책.
// 데이터 읽기·취소·계산은 개편 전 그대로. 🔴 숫자만 — 판정·권유 문장 없음 (스펙 6절).
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { findToxic } from '@shared'
import { ageMonths, dailyKcalDetail } from '@shared/nutrition'
import type { LifeStage } from '@shared/nutrition'
import { findBreed } from '@shared/breeds'
import type { FeedRecord, Food } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { shouldSendToRegister, useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import { createUserNameLookup } from '../lib/userNames'
import { seoulDate, seoulDayStart } from '../lib/today'
import AppLayout from '../components/AppLayout'
import DailyTip, { reopenDailyTip, useDailyTipClosed } from '../components/DailyTip'
import ReminderPrompt from '../components/ReminderPrompt'
import RollNumber from '../components/RollNumber'
import FrequentFoods, { useFrequentFoods } from '../components/FrequentFoods'
import WalkCard from '../components/WalkCard'
import VaccineDueCard from '../components/VaccineDueCard'
import KibbleJar from '../components/KibbleJar'
import { useDailyBase } from '../lib/vetPlan'
import { ensureSampleDog } from '../lib/sampleDog'
import { treatFits } from '../lib/treatFit'
import { Badge, Button, Card, EmptyState, ErrorText, LinkButton, Loading } from '../components/ui'
// 사료통 옆의 비숑 (2026-11-04 마스코트 세트 — 사료통 안는 포즈)
import dogJar from '../assets/3d/dog_jar.webp'
import dogFull from '../assets/3d/dog_full.webp'
import dogEmpty from '../assets/3d/dog_empty.webp'
import dogWave from '../assets/3d/dog_wave.webp'
import FoodIcon from '../components/FoodIcon'
import { Paw } from '../components/Deco'

// pending: 연결이 끊겨 아직 서버에 안 올라간 기록 (Firestore 가 대기열에 두었다가 연결되면 올린다 — 2026-11-29 B1)
type Row = FeedRecord & { id: string; food: Food; displayName: string; kcal: number | null; estimated: boolean; pending: boolean }
// 기록 줄 앞의 음식 그림은 components/FoodIcon (2026-11-05) — 사료·간식·사람 음식을 색이 아니라 그림으로 가른다
// 기록이 가리키는 제품 문서가 없을 때 대신 보여줄 것. 열량을 모르니 합계에서는 빠지고 「열량을 모르는 기록」으로 센다
const UNKNOWN_FOOD = { kind: 'treat', productName: '알 수 없는 제품', nameKey: '', kcalPerKg: null, toxic: false, createdBy: '', createdAt: null } as unknown as Food
const stages: Record<LifeStage, string> = { puppyUnder4Months: '성장기 (4개월 미만)', puppyGrowing: '성장기', adult: '성견', senior: '7세 이상' } // 「노령」은 상태 판정처럼 들려서 나이 구간으로 적는다 (2026-10-14)
// 나이 글자 — DogsPage 의 age() 와 같은 식 (두 화면이 다른 나이를 보여주면 안 된다)
function age(birthYm: string) {
  const m = ageMonths(birthYm)
  if (!Number.isFinite(m)) return '모름'
  return m < 12 ? `${m}개월` : `${Math.floor(m / 12)}살${m % 12 ? ` ${m % 12}개월` : ''}`
}
// 포크·숟가락 — 「식사 기록하기」 버튼 앞 (시안)
const FORK_SPOON = <svg className="btn-ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 2h1.6v6.2a1.9 1.9 0 0 0 1.3 1.8V2h1.6v8A1.9 1.9 0 0 0 10.8 8.2V2h1.6v7A3.5 3.5 0 0 1 9.9 12.4V22H8.3v-9.6A3.5 3.5 0 0 1 5 9V2zm12 0c1.9 0 3.5 2.2 3.5 5.2 0 2.5-1.1 4.5-2.7 5v9.8h-1.6V12.2c-1.6-.5-2.7-2.5-2.7-5C13.5 4.2 15.1 2 17 2z" /></svg>

export default function TodayPage() {
  const narrow = useNarrow()
  const { user } = useAuth()
  const { dogs, loading, stalled, settled, confirmed, offline, offlineBanner, error: dogsError } = useDogs()
  const [params, setParams] = useSearchParams()
  const askedDog = params.get('dog')
  const dog = dogs.find(d => d.id === askedDog) ?? dogs[0]
  const dogId = dog?.id
  const base = useDailyBase(dog)
  const tipClosed = useDailyTipClosed()
  // 테스트 강아지 (11/19 경진대회, 진기 「기존 유저도 이름 옆에」) — 아직 없으면 이름 옆 작은 버튼으로 만들고 바로 그 강아지로
  const [sampleBusy, setSampleBusy] = useState(false)
  async function openSample() {
    if (!user || sampleBusy || !confirmed) return
    setSampleBusy(true); setError('')
    try { const id = await ensureSampleDog(user.uid, dogs); setParams({ dog: id }) }
    catch (e) { setError(friendlyError(e)) } finally { setSampleBusy(false) }
  }
  const [date, setDate] = useState(seoulDate)
  const [records, setRecords] = useState<{ dogId: string; date: string; rows: Row[] } | null>(null)
  // 리스너 오류와 버튼(지우기·안 줬어요) 오류를 따로 — 예전엔 리스너가 setError('') 로 방금 뜬 저장 오류를 지웠다 (2026-11-29 점검 B3-3)
  const [error, setError] = useState('')
  const [listenError, setListenError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  // 로그인 사용자가 바뀌면 가족 권한에 의존한 캐시도 새로 만든다.
  const lookupName = useMemo(() => createUserNameLookup(), [user?.uid])
  const frequent = useFrequentFoods(dogId ?? '')
  useEffect(() => {
    const refresh = () => setDate(seoulDate())
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  // 2026-11-29 점검 B19: 주소의 dog 가 내 강아지가 아니면(지워졌거나 잘못된 링크) 실제로 보여 주는 강아지 id 로 주소를 바꾼다
  useEffect(() => {
    if (settled && !offline && askedDog && dog && dog.id !== askedDog) setParams({ dog: dog.id }, { replace: true })
  }, [settled, offline, askedDog, dog?.id])
  useEffect(() => {
    if (!dogId) return
    let active = true
    let revision = 0
    setListenError('')
    const foods = new Map<string, Promise<Food>>()
    const lookupFood = (id: string) => {
      if (!foods.has(id)) {
        const result = getDoc(doc(db, 'foods', id)).then(snap => {
          // 제품 문서가 없어도 그 한 줄만 「알 수 없는 제품」으로 — 예전엔 오류를 던져 오늘 화면 전체가 비었다 (2026-10-18 점검)
          if (!snap.exists()) return UNKNOWN_FOOD
          return snap.data() as Food
        })
        // 2026-11-29 점검 B11: 실패한 조회를 캐시에 남기면 다음 스냅샷도 같은 오류였다 → 실패하면 지워서 다음에 다시 읽는다
        result.catch(() => { if (foods.get(id) === result) foods.delete(id) })
        foods.set(id, result)
      }
      return foods.get(id)!
    }
    const recordsQuery = query(collection(db, 'dogs', dogId, 'records'), where('at', '>=', seoulDayStart(date)), orderBy('at', 'desc'))
    // includeMetadataChanges: 대기열 기록이 서버에 올라가면(값은 같고 hasPendingWrites 만 바뀜) 「연결되면 올라가요」 표시를 내린다
    const unsubscribe = onSnapshot(recordsQuery, { includeMetadataChanges: true }, async snapshot => {
      const current = ++revision
      try {
        const rows = await Promise.all(snapshot.docs.map(async snap => {
          const record = snap.data() as FeedRecord
          // 끊긴 채 캐시에도 없는 제품이면 그 줄만 「알 수 없는 제품」 — 화면 전체를 비우지 않는다 (연결되면 다시 읽는다)
          const foodOrUnknown = lookupFood(record.foodId).catch(e => { if (snapshot.metadata.fromCache) return UNKNOWN_FOOD; throw e })
          const [food, displayName] = await Promise.all([foodOrUnknown, lookupName(record.by)])
          // 사람 음식은 목록에서 고른 품목만 성분표 열량(kcalPerKg)이 있다 — 추정은 하지 않는다 (2026-10-30 기능 4차 D)
          const energy = food.kind === 'human' ? food.kcalPerKg ?? null : food.kcalPerKg ?? food.kcalEstimated
          return { ...record, id: snap.id, food, displayName, kcal: energy == null ? null : record.amountG / 1000 * energy, estimated: energy != null && food.kcalPerKg == null, pending: snap.metadata.hasPendingWrites }
        }))
        if (active && current === revision) { setRecords({ dogId, date, rows }); setListenError('') }
      } catch (e) { if (active && current === revision) { setRecords(null); setListenError(friendlyError(e)) } }
    }, e => { if (active) { setRecords(null); setListenError(friendlyError(e)) } })
    return () => { active = false; unsubscribe() }
  }, [dogId, date, lookupName])
  // 자동 기록은 가족 누구나 「안 줬어요」 — 지우지 않고 취소 표시로 흐리게 남긴다 (2026-10-20 진기 요청).
  // 직접 남긴 기록은 남긴 본인만 「잘못 기록했어요」 → 아예 지운다 (2026-11-19 진기 — 취소함이 쌓이면 목록이 너무 길어짐. 되돌리기 없음)
  async function remove(recordId: string, name: string) {
    if (!user || !dogId || busyId) return
    if (!window.confirm(`${name} 기록을 지울까요? 지우면 되돌릴 수 없어요.`)) return
    setBusyId(recordId); setError('')
    try { await deleteDoc(doc(db, 'dogs', dogId, 'records', recordId)) }
    catch (e) { setError(friendlyError(e)) } finally { setBusyId(null) }
  }
  async function cancel(recordId: string, cancelled = true) {
    if (!user || !dogId || busyId) return
    setBusyId(recordId); setError('')
    try { await updateDoc(doc(db, 'dogs', dogId, 'records', recordId), { cancelled, cancelledBy: user.uid, cancelledAt: serverTimestamp() }) }
    catch (e) { setError(friendlyError(e)) } finally { setBusyId(null) }
  }
  // 인사는 사람 이름으로 (시안). 이름이 없으면 그냥 인사
  // 인사는 강아지 목소리로, 시간대마다 다르게 (11/11 진기 「안녕, 보호자님 말고 "주인, 어서와!"처럼 감성을」). 서울 시각 기준. 🔴 판정·권유 문장은 넣지 않는다
  const greeting = dogGreeting(new Date())
  if (loading) return <AppLayout title={greeting}><Loading slow={stalled} /></AppLayout>
  if (dogsError) return <AppLayout title={greeting}><ErrorText message={dogsError} /></AppLayout>
  // 🔴 등록 화면으로는 서버가 「0마리」라고 확인해 준 때만 (2026-11-29 점검 B1). 연결이 끊겼고 이 기기에 저장된 강아지도 없으면 오늘 화면 틀 + 안내
  if (!dog) return shouldSendToRegister({ dogs, loading, offline, error: dogsError })
    ? <Navigate to="/dogs/new" replace />
    : <AppLayout title={greeting} offline><Card><EmptyState title="이 기기에 저장된 강아지 정보가 아직 없어요.">연결되면 바로 불러와요. 이 화면을 그대로 두셔도 돼요.</EmptyState></Card></AppLayout>
  // 예전에 「취소함」으로 남긴 직접 기록(11/19 전)은 목록에서 뺀다 — 합계에서도 원래 빠져 있었다
  const rows = records?.dogId === dogId && records.date === date ? records.rows.filter(row => row.auto || !row.cancelled) : null
  const { kcal: recommended, stage, factor, rer, growth } = dailyKcalDetail(dog)
  // 기준 열량 — 병원 양이 있으면 그 양의 열량 (2026-11-16 인터뷰 근거 기능 1). base 는 위에서 훅으로 (조건부 return 전에)
  const target = base?.kcal ?? recommended
  const byVet = base?.source === 'vet'
  const baseWord = byVet ? '병원 양' : '권장'
  const eaten = Math.round(rows?.filter(row => row.cancelled !== true).reduce((sum, row) => sum + (row.kcal ?? 0), 0) ?? 0)
  const excluded = rows?.filter(row => !row.cancelled && row.kcal == null).length ?? 0
  const dogQuery = new URLSearchParams({ dog: dogId! })
  // 2-a 남은 열량 안의 간식 — 먹인 양이 권장보다 적을 때만, 자주 주는 것 중 간식·열량 있는 것 최대 3개 (계산값일 뿐 권하지 않는다)
  const fits = rows && eaten < target ? treatFits(target - eaten, frequent.buttons.map(b => b.foodId), frequent.foods) : []
  const time = (row: Row) => row.at?.toDate ? row.at.toDate().toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }) : '시간 확인 중'
  const level = (row: Row) => row.food.kind === 'human' ? findToxic(row.food.productName)?.level : undefined
  const over = eaten > target
  // 섭취율 (2026-11-29 법·문구 점검 H1): 숫자 색은 구간과 상관없이 --accent 하나. 예전 100~120% 황갈 · 121%~ 진보라 + 누운 포즈는
  // 「주의 → 독성」 단계 경고로 읽혀서(출처 없는 우리 경계값) 뺐다. 넘은 양은 아래 칸 「권장보다 더 N kcal」 사실 문장이 말한다.
  // 그림은 100% 에서 한 번만 바뀐다(통이 찼다) — 그 위로는 단계가 없다
  const pct = target > 0 ? Math.round(eaten / target * 100) : 0
  const band = pct >= 100 ? 'full' : 'ok'
  const [, mm, dd] = date.split('-')
  const breed = findBreed(dog.breed)?.nameKo ?? dog.breed
  const dogLine = [breed, age(dog.birthYm), `${dog.weightKg} kg`].filter(Boolean).join(' · ')
  const shownError = error || listenError
  // 폰에선 통을 한 단계 작게 — 숫자 · 자주 주는 것 · 기록 버튼이 첫 화면에 들어오게 (12/5)
  const jarSize = narrow ? 116 : 216
  return <AppLayout title={greeting} offline={offlineBanner}>
    <p className="muted small home-sub num">{dog.name}의 오늘 · {Number(mm)}/{Number(dd)} 서울</p>
    <ErrorText message={shownError} />
    {/* 첫 기록 뒤 한 번 「알람 켤까요?」 (2026-11-25) — 조건이 안 맞으면 아무것도 안 그린다 */}
    {dogId && <ReminderPrompt dogId={dogId} />}
    {/* 다음 접종 (2026-11-25) — 14일 안이거나 지난 것이 있을 때만 */}
    {dogId && <VaccineDueCard dogId={dogId} birthYm={dog.birthYm} date={date} />}
    <div className="cols">
    <div className="stack">
    {/* 강아지 카드 — 한 줄. › 로 강아지 정보(/dogs) */}
    <Card className="dog-card">
      <div className="dog-row">
        <span className="avatar dog-avatar" aria-hidden="true">{dog.name.slice(0, 1)}</span>
        <div className="dog-text"><span className="dog-name-row"><b className="break">{dog.name}</b>{dog.sample && <span className="sample-badge">테스트용</span>}</span><span className="muted small num break">{dogLine}</span></div>
        {!dogs.some(d => d.sample) && <button type="button" className="sample-btn" disabled={sampleBusy || !confirmed} onClick={openSample}>{sampleBusy ? '만드는 중…' : '+ 테스트 강아지'}</button>}
        <Link className="dog-more" to={`/dogs?${dogQuery}`} aria-label="강아지 정보"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></Link>
      </div>
      {dogs.length > 1 && <div className="row dog-pick" role="group" aria-label="강아지 선택">{dogs.map(item => <Button key={item.id} variant={item.id === dogId ? 'primary' : 'secondary'} aria-pressed={item.id === dogId} onClick={() => setParams({ dog: item.id })}>{item.name}</Button>)}</div>}
    </Card>
    {/* 사료통 카드 — 먹은 열량 / 권장. 통은 가득에서 멈추고 넘은 양은 아래 숫자 칸에 */}
    <Card tone="sky" className="jar-card">
      <div className="jar-scene">
        <img key={band} className="jar-dog" src={band === 'full' ? dogFull : dogJar} alt="" width="768" height="880" data-band={band} />
        <div className="jar-wrap">
          {/* key: 강아지·날짜가 바뀌면 새로 마운트해서 그 통의 지난 높이에서 시작한다 */}
          {rows ? <KibbleJar key={`${dogId}:${date}`} value={eaten} max={target} storageKey={`gg:jar:${dogId}:${date}`} size={jarSize} /> : !shownError && <div className="jar-loading"><Loading /></div>}
          {rows && target > 0 && <span className="jar-chip num">오늘 섭취율 <b><RollNumber value={pct} fromZero />%</b><Paw /></span>}
        </div>
      </div>
      <div className="jar-stats num" role="group" aria-label="오늘 열량">
        <div><i className="stat-ico stat-ico-butter" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 11h16l-1.4 7a2 2 0 0 1-2 1.6H7.4a2 2 0 0 1-2-1.6zM7.5 9a4.5 4.5 0 0 1 9 0z" /></svg></i><span>오늘 먹은 열량</span><b><RollNumber value={eaten} /> kcal</b></div>
        <div><i className="stat-ico stat-ico-sky" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.2" /></svg></i><span>{byVet ? '병원에서 받은 양' : '권장 섭취량'}</span><b>{target} kcal</b></div>
        <div><i className="stat-ico stat-ico-blush" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 4v16M4 12h16" /></svg></i><span>{over ? `${baseWord}보다 더` : '남은 열량'}</span><b className="jar-accent">{over ? eaten - target : target - eaten} kcal</b></div>
      </div>
      {/* 11/16 디자인 리뷰: 합계에서 빠진 기록이 있다는 건 숫자 바로 아래에 — 근거 칸 속에 있으면 합계를 잘못 읽는다 */}
      {excluded > 0 && <p className="jar-excluded num">열량을 모르는 기록 {excluded}개는 합계에서 빠졌어요</p>}
      {/* 12/5 진기 「자주 주는 것을 눌러」 기록한다 → 매일 하는 일이 첫 화면에: 숫자 바로 아래 자주 주는 것, 그 아래 기록 버튼.
          성분표 촬영은 「음식」으로 갔다 (새 사료를 살 때만 하는 일) */}
      <div className="jar-frequent"><FrequentFoods dogId={dogId!} data={frequent} /></div>
      <div className="jar-actions">
        <LinkButton block to={`/records/new?${dogQuery}`}>{FORK_SPOON}식사 기록하기</LinkButton>
        <LinkButton block variant="secondary" to={`/stats?${dogQuery}`}>이번 주 보기</LinkButton>
      </div>
      <div className="jar-notes stack">
        {fits.length > 0 && <div className="treat-fit" role="group" aria-label="남은 열량 계산">
          {/* 11/29 점검 L4: 「이만큼 더 줘도 돼요」로 읽히지 않게 설명을 목록 위로 */}
          <p className="muted small">남은 열량을 이 간식 하나로 채울 때의 계산값이에요. 권하는 양이 아니에요</p>
          <ul>{fits.map(f => <li key={f.foodId} className="num break">{f.name} 약 {f.grams} g{f.pieces != null && ` (약 ${f.pieces}개)`} {f.estimated && <Badge>추정</Badge>}</li>)}</ul>
        </div>}
        {base?.vet && <p className="muted small num break">{byVet
          ? <>기준: 병원에서 받은 양 · {base.vet.productName} 하루 {base.vet.amountG} g{base.vet.estimated && ' (열량 추정)'}</>
          : <>병원 양으로 적은 {base.vet.productName}은 열량을 몰라서, 권장 열량을 기준으로 해요</>}</p>}
        <p className="muted small">{byVet && `권장 열량 ${recommended} kcal · `}{stages[stage]}{growth ? ' · 성장식' : ` · 계수 ${Number(factor.toFixed(2))}`}</p>
        {/* 「누가 권장한 숫자인가」를 숨기지 않는다 (2026-10-14 스펙 6절 점검) — 근거가 안 보이면 우리가 권한 게 된다 */}
        <details className="basis small">
          <summary>계산 근거 보기</summary>
          {/* 2026-10-30 기능 4차 B: 국내 표준과 같은 값이라는 걸 첫 줄에 (성견 95·110 kcal/kg^0.75 = 표 2-6 · docs/research/2026-10-30_국내영양표준_대조.md 6절) */}
          <p>성견 하루 권장량은 국립축산과학원 반려동물 사료 영양표준(2024) 표 2-6 과 같은 값이에요 (출처 FEDIAF 2025).</p>
          {/* 2026-10-14 인터뷰: 4명 모두 사료 양을 병원에서 정해 받았다 → 우리 숫자가 그 양과 부딪히면 병원이 먼저라는 걸 맨 위에 적는다 */}
          {byVet && base?.vet
            ? <p className="num"><b>지금 기준은 병원에서 받은 양이에요</b> — {base.vet.productName} 하루 {base.vet.amountG} g = {target} kcal{base.vet.estimated ? ' (봉투에 열량이 없어 추정값)' : ''}. 아래 권장 열량 {recommended} kcal 은 비교용으로 남겨 둔 계산이에요.</p>
            : <p><b>병원에서 정해 준 양이 있다면 그 양이 먼저예요.</b> <Link to={`/dogs/${encodeURIComponent(dog.id)}/edit#vet-plan`}>병원에서 받은 양 적기</Link> — 적어 두면 이 화면의 기준이 그 양으로 바뀌어요. 아래는 건강한 개를 기준으로 한 공식이라, 식이 관리를 받는 중이면 맞지 않을 수 있어요.</p>}
          {growth ? <>
            <p className="num">성장기 계산(국내 표준 표 2-7b): (254.1 − 135.0 × {growth.ratio.toFixed(2)}) × 체중(kg)<sup>0.75</sup> = {recommended} kcal. {growth.ratio.toFixed(2)} 은 지금 체중 {dog.weightKg} kg ÷ 다 컸을 때 체중 {growth.expectedAdultKg} kg 이에요.</p>
            <p>성장기에는 국내 영양표준 표 2-7b 의 성장식(현재 체중과 다 컸을 때 체중의 비율)으로 계산해요. 다 컸을 때 체중을 모르면 AAHA 지침의 성장 계수를 대신 써요.</p>
            <p className="muted">출처: 국립축산과학원 반려동물 사료 영양표준(2024) 표 2-7b = FEDIAF 영양 지침 2025 (Klein 등, 2019).</p>
          </> : <>
          <p className="num">기초 열량 70 × 체중(kg)<sup>0.75</sup> = {rer} kcal 에 계수 {Number(factor.toFixed(2))} 을 곱했어요.</p>
          {(stage === 'puppyUnder4Months' || stage === 'puppyGrowing') && <p>다 컸을 때 체중을 모르면 AAHA 지침의 성장 계수를 써요. 「정보 고치기」에서 예상 성체 체중을 넣으면 국내 표준 성장식(표 2-7b)으로 계산해요.</p>}
          <p>{stage === 'adult'
            ? `계수는 성견 · ${dog.neutered ? '중성화함' : '중성화 안 함'} · 하루 산책 ${dog.walkMinPerDay >= 60 ? '60분 이상' : '60분 미만'} 기준이에요.`
            : stage === 'senior' ? '계수는 7세 이상 기준이에요. 산책 시간과 상관없이 같아요.'
            : '계수는 성장기 기준이에요. 산책 시간은 반영하지 않아요.'}</p>
          <p className="muted">출처: AAHA 2021 영양·체중 관리 지침 (생애주기 · 중성화), FEDIAF 영양 지침 2025 (산책 1시간 경계 · 7세 이상).</p>
          <p className="muted">적어 주신 산책 시간을 출처의 「활동 시간」으로 읽은 것은 견강하게가 정한 방식이에요. 계산한 참고값이고, 진단이나 처방이 아니에요.</p>
          </>}
          <p className="muted">봉투에 열량이 없는 사료·간식의 「추정」 열량은 국내 영양표준(국립축산과학원 2024)에 실린 NRC 식으로 계산해요 — 성분표의 조단백·조지방·조섬유·조회분·수분으로 총에너지 → 소화율 → 가소화 에너지 → 대사에너지 순서예요.</p>
        </details>
        {dog.dailyFeed && <p className="muted small">매일 {dog.dailyFeed.times.map(t => `${t === 'morning' ? dog.dailyFeed!.morningHour : dog.dailyFeed!.eveningHour}시`).join('·')} {dog.dailyFeed.amountG}g 자동 기록 중</p>}
      </div>
    </Card>
    {/* 바로가기 줄(이번 주 · 증상 정보 · 위험 식품)은 12/5 뺐다 — 이번 주는 위 버튼, 증상 정보는 「건강」, 위험 식품은 「음식」 */}
    </div>
    <div className="stack">
    {/* 한마디 — 비숑이 오늘 숫자를 말해 준다. 🔴 권유·판정 없음: 남은/넘은 kcal 과 기록 유무만 (시안의 「조금 더 먹으면…」은 급여 권유라 뺌) */}
    {rows && <Card className="say-card">
      <h2 className="card-title"><Paw />{dog.name}의 한마디</h2>
      <div className="say-row">
        <div className="say-bubble num">
          {rows.length === 0 ? <><b>오늘은 아직 기록이 없어요</b><span className="muted small">먹은 걸 적으면 사료통이 차올라요</span></>
            : over ? <><b>{baseWord}보다 <em>{eaten - target} kcal</em> 더 먹었어요</b><span className="muted small">{byVet ? '병원에서 받은 양 기준이에요' : '병원에서 정해 준 양이 있다면 그 양이 먼저예요'}</span></>
            : eaten === target ? <><b>오늘 {baseWord} <em>{target} kcal</em> 과 같아요</b><span className="muted small">{dog.name} {byVet ? '병원에서 받은 양' : '권장량'} 기준이에요</span></>
            : <><b>{baseWord}까지 <em>{target - eaten} kcal</em> 남았어요</b><span className="muted small">{dog.name} {baseWord} {target} kcal 기준이에요</span></>}
        </div>
        {/* 말하는 비숑 = 손 흔드는 포즈. 아래 「오늘 준 것」 빈 상태의 엎드린 비숑과 겹치지 않게 (11/5 진기) */}
        {/* 폰에선 옆 메뉴 비숑이 없어서, 오늘의 한마디를 닫은 날엔 이 비숑을 누르면 다시 나온다 */}
        {tipClosed
          ? <button type="button" className="pet-btn" onClick={reopenDailyTip} aria-label="오늘의 한마디 다시 보기" title="오늘의 한마디 다시 보기"><img className="say-dog" src={dogWave} alt="" width="690" height="880" /></button>
          : <img className="say-dog" src={dogWave} alt="" width="690" height="880" />}
      </div>
    </Card>}
    {/* 오늘의 한마디(꿀팁)는 숫자 한마디 바로 아래로 — 맨 위에 있으면 기록 버튼이 첫 화면 밖으로 밀렸다 (12/5) */}
    <DailyTip variant="card" />
    <Card className="home-feed">
      <h2 className="card-title"><i className="title-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 11h16l-1.4 7a2 2 0 0 1-2 1.6H7.4a2 2 0 0 1-2-1.6zM7.5 9a4.5 4.5 0 0 1 9 0z" /></svg></i>오늘 준 것</h2>
      {rows ? rows.length === 0
        ? <EmptyState title="오늘 급여 기록이 없어요."><img className="art" src={dogEmpty} alt="" width="440" height="295" style={{ order: -1 }} />「식사 기록하기」로 방금 준 것부터 적어 보세요.</EmptyState>
        : <ul className="feed">{rows.map(row => <li key={row.id} className={row.cancelled ? 'feed-off' : ''}>
            <FoodIcon kind={row.food.kind} name={row.food.productName} size={44} className="feed-ico" />
            <div className="feed-main">
              <b className="break">{row.food.productName}</b>
              <span className="muted small num">{time(row)} · {row.pieces != null ? `${row.pieces}개 (${row.amountG} g)` : row.scoops != null ? `${row.scoops}숟가락 (${row.amountG} g)` : `${row.amountG} g`} · {row.displayName}</span>
              <span className="row" style={{ gap: 6 }}>
                {level(row) && <Badge tone={level(row)!}>{level(row) === 'toxic' ? '독성' : '주의'}</Badge>}
                {row.auto && <Badge tone="accent">자동</Badge>}
                {row.estimated && <Badge>추정</Badge>}
                {row.cancelled && <Badge>{row.auto ? '안 줬어요' : '취소함'}</Badge>}
                {row.pending && <span className="pending-badge"><Badge tone="accent">연결되면 올라가요</Badge></span>}
              </span>
            </div>
            <div className="feed-side">
              <b className="num">{row.kcal == null ? '열량 모름' : `${Math.round(row.kcal)} kcal`}</b>
              {row.auto && !row.cancelled && <Button variant="secondary" aria-label={`${row.food.productName} 안 줬어요`} disabled={busyId !== null} onClick={() => cancel(row.id)}>{busyId === row.id ? '처리 중…' : '안 줬어요'}</Button>}
              {/* 잘못 눌렀을 때 — 규칙은 cancelled 를 true·false 둘 다 받는다. 가족 누구나 (2026-12-06) */}
              {row.auto && row.cancelled && <Button variant="secondary" className="quiet-row-btn" aria-label={`${row.food.productName} 안 줬어요 되돌리기`} disabled={busyId !== null} onClick={() => cancel(row.id, false)}>{busyId === row.id ? '처리 중…' : '되돌리기'}</Button>}
              {!row.auto && row.by === user?.uid && <Button variant="secondary" className="quiet-row-btn" aria-label={`${row.food.productName} 잘못 기록했어요`} disabled={busyId !== null} onClick={() => remove(row.id, row.food.productName)}>{busyId === row.id ? '지우는 중…' : '잘못 기록했어요'}</Button>}
            </div>
          </li>)}</ul>
        : !shownError && <Loading />}
    </Card>
    <div className="home-walk"><WalkCard dogId={dogId!} date={date} lookupName={lookupName} members={dog?.members} /></div>
    </div>
    </div>
  </AppLayout>
}

/** 폰 폭인가 — 화면을 돌리거나 창을 줄여도 따라간다 */
const NARROW = '(max-width: 599px)'
function useNarrow() {
  return useSyncExternalStore(
    notify => { const mq = window.matchMedia(NARROW); mq.addEventListener('change', notify); return () => mq.removeEventListener('change', notify) },
    () => window.matchMedia(NARROW).matches,
  )
}

/** 강아지가 보호자를 맞는 한마디 — 서울 시각 기준 시간대별 */
function dogGreeting(now: Date) {
  const hour = Number(now.toLocaleString('en-US', { timeZone: 'Asia/Seoul', hour: 'numeric', hour12: false })) % 24
  if (hour >= 5 && hour < 11) return '주인, 좋은 아침! 🐾'
  if (hour >= 11 && hour < 17) return '주인, 어서와! 🐾'
  if (hour >= 17 && hour < 22) return '주인 왔다! 기다렸어 🐾'
  return '주인, 아직 안 자? 🐾'
}
