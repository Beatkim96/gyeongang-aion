// 주간 통계 (2026-10-27 기능 2차 B) — /stats?dog=. 서울 날짜 기준 오늘 포함 7일.
// 🔴 판정 없음: 평균보다 많다/적다, 좋다/나쁘다 같은 말을 쓰지 않는다. 날마다 숫자와 권장 선만.
import { useEffect, useMemo, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { collection, doc, getDoc, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { dailyKcalDetail } from '@shared/nutrition'
import { useDailyBase } from '../lib/vetPlan'
import type { FeedRecord, Food, WalkRecord } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { shouldSendToRegister, useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import { seoulDate, seoulDayStart } from '../lib/today'
import { createUserNameLookup } from '../lib/userNames'
import { weekDays, weekStats, type StatRecord } from '../lib/weekStats'
import { walkDays, type WalkDayInput } from '../lib/walks'
import AppLayout from '../components/AppLayout'
import dogChart from '../assets/3d/dog_chart.webp'
import { Button, Card, ErrorText, LinkButton, Loading } from '../components/ui'

const weekday = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', weekday: 'short' })
const dayLabel = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))} (${weekday.format(seoulDayStart(day))})`

export default function StatsPage() {
  const { user } = useAuth()
  const { dogs, loading, stalled, offline, offlineBanner, error: dogsError } = useDogs()
  const [params, setParams] = useSearchParams()
  const dog = dogs.find(d => d.id === params.get('dog')) ?? dogs[0]
  const dogId = dog?.id
  const base = useDailyBase(dog) // 병원 양이 있으면 그 양이 기준 (2026-11-16 인터뷰 근거 기능 1)
  const [today, setToday] = useState(seoulDate)
  const days = useMemo(() => weekDays(today), [today])
  const [records, setRecords] = useState<{ key: string; rows: StatRecord[] } | null>(null)
  const [names, setNames] = useState<Map<string, string>>(new Map())
  const [error, setError] = useState('')
  const lookupName = useMemo(() => createUserNameLookup(), [user?.uid])
  useEffect(() => {
    const refresh = () => setToday(seoulDate())
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  const key = `${dogId}|${today}`
  useEffect(() => {
    if (!dogId) return
    let active = true
    let revision = 0
    setError('')
    const foods = new Map<string, Promise<Food | null>>()
    const lookupFood = (id: string) => {
      if (!foods.has(id)) foods.set(id, getDoc(doc(db, 'foods', id)).then(snap => snap.exists() ? snap.data() as Food : null))
      return foods.get(id)!
    }
    const q = query(collection(db, 'dogs', dogId, 'records'), where('at', '>=', seoulDayStart(days[0])), orderBy('at', 'desc'))
    const unsubscribe = onSnapshot(q, async snapshot => {
      const current = ++revision
      try {
        const rows = await Promise.all(snapshot.docs.map(async snap => {
          const record = snap.data() as FeedRecord
          const food = await lookupFood(record.foodId)
          // 오늘 화면과 같은 계산 — 사람 음식·제품 문서 없음·열량 정보 없음은 「열량 모름」
          const energy = !food ? null : food.kind === 'human' ? food.kcalPerKg ?? null : food.kcalPerKg ?? food.kcalEstimated ?? null
          return { day: record.at?.toDate ? seoulDate(record.at.toDate()) : seoulDate(), by: record.by, kcal: energy == null ? null : record.amountG / 1000 * energy, cancelled: record.cancelled === true }
        }))
        if (active && current === revision) { setRecords({ key: `${dogId}|${days[6]}`, rows }); setError('') }
      } catch (e) { if (active && current === revision) setError(friendlyError(e)) }
    }, e => { if (active) setError(friendlyError(e)) })
    return () => { active = false; unsubscribe() }
  }, [dogId, days])
  // 산책 기록 — 날마다 합계 분만 (2026-10-28 기능 3차 3). 7일보다 오래된 산책은 어느 화면에도 없다
  const [walks, setWalks] = useState<{ key: string; rows: WalkDayInput[] } | null>(null)
  useEffect(() => {
    if (!dogId) return
    const q = query(collection(db, 'dogs', dogId, 'walks'), where('at', '>=', seoulDayStart(days[0])), orderBy('at', 'desc'))
    return onSnapshot(q, snap => {
      setWalks({ key: `${dogId}|${days[6]}`, rows: snap.docs.map(d => {
        const w = d.data() as WalkRecord
        return { day: w.at?.toDate ? seoulDate(w.at.toDate()) : seoulDate(), minutes: w.minutes }
      }) })
    }, e => setError(friendlyError(e)))
  }, [dogId, days])
  const walkStats = walks?.key === key ? walkDays(walks.rows, days) : null
  const rows = records?.key === key ? records.rows : null
  const stats = rows ? weekStats(rows, days) : null
  const peopleKey = stats?.people.map(p => p.by).join(',') ?? ''
  useEffect(() => {
    if (!peopleKey) return
    let active = true
    Promise.all(peopleKey.split(',').map(async uid => [uid, await lookupName(uid).catch(() => '가족')] as const))
      .then(list => { if (active) setNames(new Map(list)) })
    return () => { active = false }
  }, [peopleKey, lookupName])

  if (loading) return <AppLayout title="이번 주"><Loading slow={stalled} /></AppLayout>
  if (dogsError) return <AppLayout title="이번 주"><ErrorText message={dogsError} /></AppLayout>
  // 등록 화면으로는 서버가 「0마리」라고 확인해 준 때만 (2026-11-29 점검 B1)
  if (!dog) return shouldSendToRegister({ dogs, loading, offline, error: dogsError }) ? <Navigate to="/dogs/new" replace /> : <AppLayout title="이번 주" offline><Card><p className="muted">이 기기에 저장된 강아지 정보가 아직 없어요. 연결되면 바로 불러와요.</p></Card></AppLayout>
  const target = base?.kcal ?? dailyKcalDetail(dog).kcal
  const baseLabel = base?.source === 'vet' ? '하루 병원 양' : '하루 권장'
  const scale = Math.max(target, ...(stats?.days.map(d => d.kcal) ?? [0]), 1)
  const pct = (kcal: number) => `${Math.min(kcal / scale, 1) * 100}%`
  return <AppLayout title={`${dog.name}의 이번 주`} pet={dogChart} offline={offlineBanner}>
    <p className="muted small">{days[0]} ~ {days[6]} · 서울 기준 · 오늘 포함 7일</p>
    {dogs.length > 1 && <div className="row" role="group" aria-label="강아지 선택">{dogs.map(item => <Button key={item.id} variant={item.id === dogId ? 'primary' : 'secondary'} aria-pressed={item.id === dogId} onClick={() => setParams({ dog: item.id })}>{item.name}</Button>)}</div>}
    <ErrorText message={error} />
    <div className="cols">
      <Card className="stat-card">
        <h2>날마다 먹인 열량</h2>
        {!stats ? !error && <Loading /> : <>
          {/* 11/16 개편: 한눈에 보는 숫자 셋을 먼저, 세로선이 무엇인지는 그래프 위에 (예전엔 아래 작은 글씨) */}
          <div className="week-sum num" role="group" aria-label="이번 주 요약">
            <div><span>7일 합계</span><b>{stats.days.reduce((a, d) => a + d.kcal, 0)} kcal</b></div>
            <div><span>{baseLabel}</span><b>{target} kcal</b></div>
            <div><span>기록한 날</span><b>{stats.days.filter(d => d.count > 0).length} / 7일</b></div>
          </div>
          <p className="week-legend-top small"><span className="week-legend" aria-hidden="true" /> 세로선: {baseLabel} {target} kcal</p>
          <ul className="week" aria-label="날마다 먹인 열량">{stats.days.map(d => <li key={d.day}>
            <span className="week-day num">{dayLabel(d.day)}{d.day === today && <span className="muted week-today">오늘</span>}</span>
            <span className="week-track" aria-hidden="true"><span className="week-bar" style={{ width: pct(d.kcal) }} /><span className="week-target" style={{ left: pct(target) }} /></span>
            <span className="week-num num">{d.count === 0 ? <span className="muted">기록 없음</span> : <><b>{d.kcal}</b> kcal</>}{d.unknown > 0 && <span className="muted"> · 열량 모름 {d.unknown}개</span>}</span>
          </li>)}</ul>
          <p className="muted small">취소한 기록은 빠져요.</p>
          {stats.unknown > 0 && <p className="muted small">열량을 모르는 기록 {stats.unknown}개는 합계에서 빠졌어요</p>}
          <details className="more">
            <summary>계산 기준</summary>
            <p>권장 열량은 지금 체중({dog.weightKg} kg) 기준으로 계산했어요. 지난 날의 체중과 다를 수 있어요.</p>
          </details>
        </>}
      </Card>
      <Card className="stat-card">
        <h2>날마다 산책</h2>
        {!walkStats ? !error && <Loading /> : <>
          <p className="num walk-total">이번 주 <b>{walkStats.reduce((a, d) => a + d.minutes, 0)}분</b> · {walkStats.filter(d => d.minutes > 0).length}일</p>
          {/* 11/16: 7줄 목록 → 한 줄 7칸 (산책은 열량 계산에 안 쓰여서 자리를 덜 쓰게) */}
          <ul className="walk-week" aria-label="날마다 산책">{walkStats.map(d => <li key={d.day} className={d.minutes > 0 ? 'on' : ''}>
            <span className="small">{weekday.format(seoulDayStart(d.day))}{d.day === today && <span className="sr-only"> 오늘</span>}</span>
            <b className="num">{d.minutes}분</b>
          </li>)}</ul>
        </>}
        <p className="muted small">산책 기록은 하루 권장 열량 계산에 쓰지 않아요.</p>
      </Card>
      <Card className="stat-card">
        <h2>가족별</h2>
        {!stats ? !error && <Loading /> : stats.people.length === 0
          ? <p className="muted">이번 주 기록이 없어요.</p>
          : <ul className="feed" aria-label="가족별 기록">{stats.people.map(p => <li key={p.by}>
              <b className="break">{names.get(p.by) ?? '…'}</b>
              <span className="num">{p.count}번 · {p.kcal} kcal</span>
            </li>)}</ul>}
        <p className="muted small">열량을 모르는 기록도 횟수에는 들어가요.</p>
      </Card>
    </div>
    <LinkButton variant="secondary" to={`/today?${new URLSearchParams({ dog: dogId! })}`}>오늘 보기</LinkButton>
  </AppLayout>
}
