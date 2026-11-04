import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { collection, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { findToxic } from '@shared'
import { dailyKcalDetail } from '@shared/nutrition'
import type { LifeStage } from '@shared/nutrition'
import type { FeedRecord, Food } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import { createUserNameLookup } from '../lib/userNames'
import { seoulDate, seoulDayStart } from '../lib/today'
import AppLayout from '../components/AppLayout'
import FrequentFoods, { useFrequentFoods } from '../components/FrequentFoods'
import WalkCard from '../components/WalkCard'
import { treatFits } from '../lib/treatFit'
import { Badge, Button, Card, EmptyState, ErrorText, LinkButton, Loading, ProgressRing } from '../components/ui'
import dogPeek from '../assets/3d/dog_peek.webp'
import dogEmpty from '../assets/3d/dog_empty.webp'

type Row = FeedRecord & { id: string; food: Food; displayName: string; kcal: number | null; estimated: boolean }
// 기록 줄 앞의 동그란 표시 — 사료(밥그릇) · 간식(뼈다귀) · 사람 음식(접시). 색만으로 구분하지 않게 모양도 다르다
const KIND_ICON: Record<Food['kind'], string> = {
  feed: 'M4 11h16l-1.4 7a2 2 0 0 1-2 1.6H7.4a2 2 0 0 1-2-1.6zM7.5 9a4.5 4.5 0 0 1 9 0z',
  treat: 'M7.5 4a2.5 2.5 0 0 1 2.3 3.4l6.8 6.8A2.5 2.5 0 1 1 18 18.6 2.5 2.5 0 1 1 14.2 16.6L7.4 9.8A2.5 2.5 0 1 1 5.4 6 2.5 2.5 0 0 1 7.5 4z',
  human: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 3.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9z',
}
// 기록이 가리키는 제품 문서가 없을 때 대신 보여줄 것. 열량을 모르니 합계에서는 빠지고 「열량을 모르는 기록」으로 센다
const UNKNOWN_FOOD = { kind: 'treat', productName: '알 수 없는 제품', nameKey: '', kcalPerKg: null, toxic: false, createdBy: '', createdAt: null } as unknown as Food
const stages: Record<LifeStage, string> = { puppyUnder4Months: '성장기 (4개월 미만)', puppyGrowing: '성장기', adult: '성견', senior: '7세 이상' } // 「노령」은 상태 판정처럼 들려서 나이 구간으로 적는다 (2026-10-14)

export default function TodayPage() {
  const { user } = useAuth()
  const { dogs, loading, error: dogsError } = useDogs()
  const [params, setParams] = useSearchParams()
  const dog = dogs.find(d => d.id === params.get('dog')) ?? dogs[0]
  const dogId = dog?.id
  const [date, setDate] = useState(seoulDate)
  const [records, setRecords] = useState<{ dogId: string; date: string; rows: Row[] } | null>(null)
  const [error, setError] = useState('')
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
  useEffect(() => {
    if (!dogId) return
    let active = true
    let revision = 0
    setError('')
    const foods = new Map<string, Promise<Food>>()
    const lookupFood = (id: string) => {
      if (!foods.has(id)) foods.set(id, getDoc(doc(db, 'foods', id)).then(snap => {
        // 제품 문서가 없어도 그 한 줄만 「알 수 없는 제품」으로 — 예전엔 오류를 던져 오늘 화면 전체가 비었다 (2026-10-18 점검)
        if (!snap.exists()) return UNKNOWN_FOOD
        return snap.data() as Food
      }))
      return foods.get(id)!
    }
    const recordsQuery = query(collection(db, 'dogs', dogId, 'records'), where('at', '>=', seoulDayStart(date)), orderBy('at', 'desc'))
    const unsubscribe = onSnapshot(recordsQuery, async snapshot => {
      const current = ++revision
      try {
        const rows = await Promise.all(snapshot.docs.map(async snap => {
          const record = snap.data() as FeedRecord
          const [food, displayName] = await Promise.all([lookupFood(record.foodId), lookupName(record.by)])
          // 사람 음식은 목록에서 고른 품목만 성분표 열량(kcalPerKg)이 있다 — 추정은 하지 않는다 (2026-10-30 기능 4차 D)
          const energy = food.kind === 'human' ? food.kcalPerKg ?? null : food.kcalPerKg ?? food.kcalEstimated
          return { ...record, id: snap.id, food, displayName, kcal: energy == null ? null : record.amountG / 1000 * energy, estimated: energy != null && food.kcalPerKg == null }
        }))
        if (active && current === revision) { setRecords({ dogId, date, rows }); setError('') }
      } catch (e) { if (active && current === revision) { setRecords(null); setError(friendlyError(e)) } }
    }, e => { if (active) { setRecords(null); setError(friendlyError(e)) } })
    return () => { active = false; unsubscribe() }
  }, [dogId, date, lookupName])
  // 기록은 지우지 않고 「취소」 표시만 한다 (스펙 3절 — 지난 기록은 지우지 않는다). 합계에서는 빠지고 목록엔 흐리게 남는다.
  // 자동 기록은 가족 누구나 「안 줬어요」, 직접 남긴 기록은 남긴 본인만 「잘못 기록했어요」·「되돌리기」 (2026-10-20 진기 요청)
  async function cancel(recordId: string, cancelled = true) {
    if (!user || !dogId || busyId) return
    setBusyId(recordId); setError('')
    try { await updateDoc(doc(db, 'dogs', dogId, 'records', recordId), { cancelled, cancelledBy: user.uid, cancelledAt: serverTimestamp() }) }
    catch (e) { setError(friendlyError(e)) } finally { setBusyId(null) }
  }
  if (loading) return <AppLayout title="오늘"><Loading /></AppLayout>
  if (dogsError) return <AppLayout title="오늘"><ErrorText message={dogsError} /></AppLayout>
  if (!dog) return <Navigate to="/dogs/new" replace />
  const rows = records?.dogId === dogId && records.date === date ? records.rows : null
  const { kcal: target, stage, factor, rer, growth } = dailyKcalDetail(dog)
  const eaten = Math.round(rows?.filter(row => row.cancelled !== true).reduce((sum, row) => sum + (row.kcal ?? 0), 0) ?? 0)
  const excluded = rows?.filter(row => !row.cancelled && row.kcal == null).length ?? 0
  const dogQuery = new URLSearchParams({ dog: dogId! })
  // 2-a 남은 열량 안의 간식 — 먹인 양이 권장보다 적을 때만, 자주 주는 것 중 간식·열량 있는 것 최대 3개 (계산값일 뿐 권하지 않는다)
  const fits = rows && eaten < target ? treatFits(target - eaten, frequent.buttons.map(b => b.foodId), frequent.foods) : []
  const time = (row: Row) => row.at?.toDate ? row.at.toDate().toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }) : '시간 확인 중'
  const level = (row: Row) => row.food.kind === 'human' ? findToxic(row.food.productName)?.level : undefined
  return <AppLayout title={`${dog.name}의 오늘`}>
    <p className="muted small">{date} · 서울 기준</p>
    {dogs.length > 1 && <div className="row" aria-label="강아지 선택">{dogs.map(item => <Button key={item.id} variant={item.id === dogId ? 'primary' : 'secondary'} aria-pressed={item.id === dogId} onClick={() => setParams({ dog: item.id })}>{item.name}</Button>)}</div>}
    <ErrorText message={error} />
    <div className="cols">
    <div className="stack">
    <Card tone="sky" className={`today-hero ${rows && rows.length > 0 ? 'has-peek' : ''}`}>
      {rows ? <ProgressRing value={eaten} max={target} /> : !error && <Loading />}
      <div className="stack" style={{ gap: 4 }}>
        <h2 className="num">권장 {target} kcal 중 {eaten} kcal</h2>
        {rows && <p className="num">{eaten <= target ? `권장까지 ${target - eaten} kcal` : `권장량보다 ${eaten - target} kcal 더`}</p>}
        {fits.length > 0 && <div className="treat-fit" role="group" aria-label="남은 열량 계산">
          <ul>{fits.map(f => <li key={f.foodId} className="num break">{f.name} 약 {f.grams} g{f.pieces != null && ` (약 ${f.pieces}개)`} {f.estimated && <Badge>추정</Badge>}</li>)}</ul>
          <p className="muted small">남은 열량을 이 간식 하나로 채울 때의 계산값이에요</p>
        </div>}
        <p className="muted small">{stages[stage]}{growth ? ' · 성장식' : ` · 계수 ${Number(factor.toFixed(2))}`}</p>
        {excluded > 0 && <p className="muted small">열량을 모르는 기록 {excluded}개는 합계에서 빠졌어요</p>}
        {/* 「누가 권장한 숫자인가」를 숨기지 않는다 (2026-10-14 스펙 6절 점검) — 근거가 안 보이면 우리가 권한 게 된다 */}
        <details className="basis small">
          <summary>계산 근거 보기</summary>
          {/* 2026-10-30 기능 4차 B: 국내 표준과 같은 값이라는 걸 첫 줄에 (성견 95·110 kcal/kg^0.75 = 표 2-6 · docs/research/2026-10-30_국내영양표준_대조.md 6절) */}
          <p>성견 하루 권장량은 국립축산과학원 반려동물 사료 영양표준(2024) 표 2-6 과 같은 값이에요 (출처 FEDIAF 2025).</p>
          {/* 2026-10-14 인터뷰: 4명 모두 사료 양을 병원에서 정해 받았다 → 우리 숫자가 그 양과 부딪히면 병원이 먼저라는 걸 맨 위에 적는다 */}
          <p><b>병원에서 정해 준 양이 있다면 그 양이 먼저예요.</b> 아래는 건강한 개를 기준으로 한 공식이라, 식이 관리를 받는 중이면 맞지 않을 수 있어요.</p>
          {growth ? <>
            <p className="num">성장기 계산(국내 표준 표 2-7b): (254.1 − 135.0 × {growth.ratio.toFixed(2)}) × 체중(kg)<sup>0.75</sup> = {target} kcal. {growth.ratio.toFixed(2)} 은 지금 체중 {dog.weightKg} kg ÷ 다 컸을 때 체중 {growth.expectedAdultKg} kg 이에요.</p>
            <p>생후 1년 미만은 국내 영양표준 표 2-7b 의 성장식(현재 체중과 다 컸을 때 체중의 비율)으로 계산해요. 다 컸을 때 체중을 모르면 AAHA 지침의 성장 계수를 대신 써요.</p>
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
      </div>
      {/* 카드 위 모서리에 걸쳐 내다보는 강아지. 기록이 없을 땐 아래 빈 상태에 강아지가 있으니 뺀다 — 한 화면에 두 마리는 어수선하다 */}
      {rows && rows.length > 0 && <img className="peek" src={dogPeek} alt="" width="440" height="325" />}
    </Card>
    <div className="row">
      <LinkButton to={`/records/new?${dogQuery}`}>기록 추가</LinkButton>
      <LinkButton variant="secondary" to={`/foods/scan?${dogQuery}`}>성분표 촬영</LinkButton>
    </div>
    <p className="small row"><Link className="link" to={`/stats?${dogQuery}`}>이번 주 보기</Link><Link className="link" to={`/symptoms?${dogQuery}`}>증상 정보</Link></p>
    <FrequentFoods dogId={dogId!} data={frequent} />
    <WalkCard dogId={dogId!} date={date} lookupName={lookupName} />
    </div>
    <Card>
      <h2>오늘 준 것</h2>
      {rows ? rows.length === 0
        ? <EmptyState title="오늘 급여 기록이 없어요."><img className="art" src={dogEmpty} alt="" width="440" height="295" style={{ order: -1 }} />「기록 추가」로 방금 준 것부터 적어 보세요.</EmptyState>
        : <ul className="feed">{rows.map(row => <li key={row.id} className={row.cancelled ? 'feed-off' : ''}>
            <span className={`feed-ico feed-ico-${row.food.kind}`} aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d={KIND_ICON[row.food.kind]} /></svg></span>
            <div className="feed-main">
              <b className="break">{row.food.productName}</b>
              <span className="muted small num">{time(row)} · {row.pieces != null ? `${row.pieces}개 (${row.amountG} g)` : `${row.amountG} g`} · {row.displayName}</span>
              <span className="row" style={{ gap: 6 }}>
                {level(row) && <Badge tone={level(row)!}>{level(row) === 'toxic' ? '독성' : '주의'}</Badge>}
                {row.auto && <Badge tone="accent">자동</Badge>}
                {row.estimated && <Badge>추정</Badge>}
                {row.cancelled && <Badge>{row.auto ? '안 줬어요' : '취소함'}</Badge>}
              </span>
            </div>
            <div className="feed-side">
              <b className="num">{row.kcal == null ? '열량 모름' : `${Math.round(row.kcal)} kcal`}</b>
              {row.auto && !row.cancelled && <Button variant="secondary" disabled={busyId !== null} onClick={() => cancel(row.id)}>{busyId === row.id ? '처리 중…' : '안 줬어요'}</Button>}
              {!row.auto && row.by === user?.uid && <Button variant="secondary" className="quiet-row-btn" aria-label={`${row.food.productName} ${row.cancelled ? '취소 되돌리기' : '잘못 기록했어요'}`} disabled={busyId !== null} onClick={() => cancel(row.id, !row.cancelled)}>{busyId === row.id ? '처리 중…' : row.cancelled ? '되돌리기' : '잘못 기록했어요'}</Button>}
            </div>
          </li>)}</ul>
        : !error && <Loading />}
    </Card>
    </div>
    {dog.dailyFeed && <p className="muted small">매일 {dog.dailyFeed.times.map(t => `${t === 'morning' ? dog.dailyFeed!.morningHour : dog.dailyFeed!.eveningHour}시`).join('·')} {dog.dailyFeed.amountG}g 자동 기록 중</p>}
  </AppLayout>
}
