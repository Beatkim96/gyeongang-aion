// 숫자로 비교 — /foods/compare (2026-10-30 기능 4차 E, 설계 6). 고정 데이터(shared/compare.ts)를 고른 숫자 하나로 줄 세운다.
// 🔴 「추천」은 이 화면 제목에만 (설계 6 · CLAUDE.md). 기준은 같은 화면 「어떻게 골랐나요」에 밝힌다.
//    처방식은 뱃지만 — 어떤 질병용인지 적지 않는다. 개의 건강 상태에 맞춘 말은 없다.
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { COMPARE_ITEMS, COMPARE_METHOD, isExampleCompare, priceDateRange, SORT_LABEL, sortCompare, type CompareItem, type CompareKind, type CompareSort } from '@shared/compare'
import { foodNameKey } from '@shared/foodKey'
import { OFFICIAL_CREATOR } from '@shared/types'
import { db } from '../firebase'
import AppLayout from '../components/AppLayout'
import FoodsTabs from '../components/FoodsTabs'
import { Badge, Card, EmptyState, Field, Segmented } from '../components/ui'
import { Link } from 'react-router-dom'

export const COMPARE_TITLE = '숫자로 비교한 추천 — 사료 · 간식'
const won = (n: number | null) => n == null ? '모름' : `${Math.round(n).toLocaleString('ko-KR')}원`
/** 1,000kcal당 가격은 열량이 있어야 나온다 — 열량이 없으면 「열량 미표기」 */
const per1000 = (item: CompareItem) => item.pricePer1000kcal != null ? won(item.pricePer1000kcal) : item.kcalPerKg == null ? '열량 미표기' : '모름'
const pct = (n: number | null) => n == null ? '모름' : `${n}%`
const SORT_DIR: Record<CompareSort, string> = { pricePer1000kcal: '싼 순', pricePerKg: '싼 순', crudeProtein: '높은 순', crudeFat: '높은 순' }

export default function ComparePage() {
  const [params] = useSearchParams()
  const dog = params.get('dog')
  const [kind, setKind] = useState<CompareKind>('feed')
  const [sort, setSort] = useState<CompareSort>('pricePer1000kcal')
  // 공식 제품 문서(createdBy "official")가 있으면 「기록하기」가 그 제품으로 바로 간다. 없으면 이름으로 검색해 둔 기록 화면
  const [official, setOfficial] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    let active = true
    getDocs(query(collection(db, 'foods'), where('createdBy', '==', OFFICIAL_CREATOR)))
      .then(snap => { if (active) setOfficial(new Map(snap.docs.map(d => [String(d.data().nameKey ?? ''), d.id]))) })
      .catch(() => { /* 못 읽어도 이름 검색으로 간다 */ })
    return () => { active = false }
  }, [])
  // 간식은 열량 표기가 없는 게 많다 — 1,000kcal당 가격을 아는 간식이 하나도 없으면 kg당 가격으로 바꾼다
  function changeKind(next: CompareKind) {
    setKind(next)
    if (sort === 'pricePer1000kcal' && !COMPARE_ITEMS.some(i => i.kind === next && i.pricePer1000kcal != null)) setSort('pricePerKg')
  }
  const items = sortCompare(COMPARE_ITEMS, kind, sort)
  const dates = priceDateRange(COMPARE_ITEMS)
  const recordLink = (item: CompareItem) => {
    const id = official.get(foodNameKey(item.productName))
    return `/records/new?${new URLSearchParams({ ...(dog ? { dog } : {}), ...(id ? { food: id } : { q: item.productName }) })}`
  }
  return <AppLayout title={COMPARE_TITLE}>
    <FoodsTabs />
    <details className="basis small" aria-label="어떻게 골랐나요">
      <summary>어떻게 골랐나요</summary>
      <ul>{COMPARE_METHOD.criteria.map(c => <li key={c}>{c}</li>)}</ul>
      {dates && <p className="num">가격 조사일: {dates.from === dates.to ? dates.from : `${dates.from} ~ ${dates.to}`}</p>}
      {COMPARE_METHOD.sources.length > 0 && <p className="muted">기준 출처: {COMPARE_METHOD.sources.map((s, i) => <span key={s.url}>{i > 0 && ' · '}<a className="link" href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></span>)}</p>}
      <p className="muted">개의 건강 상태나 질병에 맞춰 고른 목록이 아니에요. 병원에서 정해 준 사료가 있다면 그 사료가 먼저예요.</p>
    </details>
    <Card>
      <Segmented value={kind} onChange={changeKind} options={[{ value: 'feed', label: '사료' }, { value: 'treat', label: '간식' }]} />
      <Field label="줄 세우는 기준"><select value={sort} onChange={e => setSort(e.target.value as CompareSort)}>
        {(Object.keys(SORT_LABEL) as CompareSort[]).map(k => <option key={k} value={k}>{SORT_LABEL[k]} ({SORT_DIR[k]})</option>)}
      </select></Field>
      <p className="muted small" role="status">{items.length}개 · {SORT_LABEL[sort]} {SORT_DIR[sort]} · 숫자가 없는 제품은 맨 뒤</p>
      {items.length === 0 ? <EmptyState title="아직 비교할 제품이 없어요." /> : <ol className="food-management compare-list" aria-label="비교 목록">{items.map(item => <li key={item.id}>
        <div>
          <b className="break">{item.productName}</b> {item.prescription && <Badge>처방식</Badge>} {isExampleCompare(item) && <Badge>예시</Badge>}
          <p className="muted small">{item.brand}</p>
          <p className="small num">1,000kcal당 {per1000(item)} · kg당 {won(item.pricePerKg)} · 조단백 {pct(item.crudeProtein)} · 조지방 {pct(item.crudeFat)} · {item.kcalPerKg == null ? '열량 미표기' : `${item.kcalPerKg} kcal/kg`}</p>
          <p className="muted small num">{item.priceSource.packSize} {won(item.priceSource.price)} ({item.priceSource.date} 조사){item.meets && ` · AAFCO 성견 최소치 ${item.meets.aafcoAdult ? '이상' : '미만'} · FEDIAF 성견 최소치 ${item.meets.fediafAdult ? '이상' : '미만'}`}</p>
          <p className="small"><a className="link" href={item.priceSource.url} target="_blank" rel="noopener noreferrer">가격 출처</a> · <a className="link" href={item.nutritionSource.url} target="_blank" rel="noopener noreferrer">성분 출처</a></p>
        </div>
        <div className="food-management-actions"><Link className="btn btn-secondary" aria-label={`${item.productName} 기록하기`} to={recordLink(item)}>기록하기</Link></div>
      </li>)}</ol>}
    </Card>
  </AppLayout>
}
