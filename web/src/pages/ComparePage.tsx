// 숫자로 비교 — /foods/compare (2026-10-30 기능 4차 E, 설계 6). 고정 데이터(shared/compare.ts)를 고른 숫자 하나로 줄 세운다.
// 🔴 「추천」이라는 말은 쓰지 않는다 (11/16 진기 — 제목도 「사료·간식 숫자 비교」). 기준은 같은 화면 「어떻게 골랐나요」에 밝힌다.
//    처방식은 뱃지만 — 어떤 질병용인지 적지 않는다. 개의 건강 상태에 맞춘 말은 없다.
// 11/25: 인기순(네이버 구매 BEST 주간 순위, 기본값) · 오름차순/내림차순 · 봉투 그대로/수분 뺀 값(건물 기준). 「싼 순」은 쓰지 않는다 (멘토: 싸 보인다)
// 11/25 필터: 생애주기 · 크기 · 빼고 볼 원료(보호자가 고름). 🔴 질병 · 건강 상태 기준은 없다 — 「알러지에 좋은」 같은 말도 쓰지 않는다 (CLAUDE.md).
//    제조사가 밝히지 않은 칸은 「정보 없음」으로 남겨 보여 주고, 「모르는 제품 숨기기」를 켜면 뺀다. 줄 세우기(기준 · 방향 · 건물 기준)는 거른 뒤 그대로
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { COMPARE_ITEMS, COMPARE_METHOD, COMPARE_PAGE_SIZE, compareValue, CRUDE_DEF, DEFAULT_DIR, DIR_LABEL, filterCompare, filterMatch, isExampleCompare, LIFE_STAGE_LABEL, meetsLine, popularityDateRange, priceDateRange, proteinOptions, SIZE_LABEL, SORT_LABEL, sortCompare, type CompareFilter, type CompareItem, type CompareKind, type CompareSort, type FilterField, type NutrientBasis, type SortDir } from '@shared/compare'
import { foodNameKey } from '@shared/foodKey'
import { OFFICIAL_CREATOR } from '@shared/types'
import { db } from '../firebase'
import AppLayout from '../components/AppLayout'
import dogCompare from '../assets/3d/dog_compare.webp'
import FoodsTabs from '../components/FoodsTabs'
import FoodIcon from '../components/FoodIcon'
import { BuyDisclosure, BuyRow } from '../components/BuyLinks'
import { Badge, Button, Card, EmptyState, Field, Segmented } from '../components/ui'
import { Link } from 'react-router-dom'

export const COMPARE_TITLE = '사료·간식 숫자 비교' // 11/16 진기 — 「추천」을 빼고 숫자 비교라는 것만
const DM_NOTE = '습식은 수분이 많아 봉투 숫자가 낮아 보여요. 수분을 빼고 비교한 값이에요. 수분 표기가 없으면 「모름」이에요.'
const won = (n: number | null) => n == null ? '모름' : `${Math.round(n).toLocaleString('ko-KR')}원`
/** 1,000kcal당 가격은 열량이 있어야 나온다 — 열량이 없으면 「열량 미표기」 */
const per1000 = (item: CompareItem) => item.pricePer1000kcal != null ? won(item.pricePer1000kcal) : item.kcalPerKg == null ? '열량 미표기' : '모름'
const pct = (n: number | null) => n == null ? '모름' : `${n}%`
const rankText = (item: CompareItem) => item.popularity.rank == null ? '순위 밖' : `${item.popularity.rank}위`
const POP_SHORT = '네이버 구매 BEST'
/** 줄마다 보이는 이름 — 건물 기준이면 성분 이름 옆에 밝힌다 */
const shortLabel = (sort: CompareSort, basis: NutrientBasis) => sort === 'popularity' ? POP_SHORT : sort === 'pricePer1000kcal' ? '1,000kcal당' : sort === 'pricePerKg' ? 'kg당'
  : `${sort === 'crudeProtein' ? '조단백' : '조지방'}${basis === 'dm' ? '(수분 뺀 값)' : ''}`
/** 지금 고른 기준의 값 — 줄마다 맨 앞에 크게 (11/16 디자인 리뷰: 가격·성분·출처가 한 덩어리라 무엇으로 줄 세웠는지 안 보였다) */
const sortValue = (item: CompareItem, sort: CompareSort, basis: NutrientBasis) => sort === 'popularity' ? rankText(item) : sort === 'pricePer1000kcal' ? per1000(item) : sort === 'pricePerKg' ? won(item.pricePerKg) : pct(compareValue(item, sort, basis))
const SORTS = Object.keys(SORT_LABEL) as CompareSort[]
type Stage = NonNullable<CompareFilter['lifeStage']>
type Size = NonNullable<CompareFilter['size']>
const STAGES = Object.keys(LIFE_STAGE_LABEL) as Stage[]
const SIZES = Object.keys(SIZE_LABEL) as Size[]
const FIELD_LABEL: Record<FilterField, string> = { lifeStage: '생애주기', size: '크기', protein: '원료' }
/** 줄마다 「대상 · 원료」 한 줄 — 모르면 「정보 없음」 */
const stageText = (item: CompareItem) => item.lifeStage == null ? '정보 없음' : item.lifeStage.includes('all') ? '전연령' : item.lifeStage.map(s => LIFE_STAGE_LABEL[s as Stage]).join(' · ')
const sizeText = (item: CompareItem) => item.size == null ? '정보 없음' : item.size.includes('all') ? '전견종' : item.size.map(s => SIZE_LABEL[s as Size]).join(' · ')
const proteinText = (item: CompareItem) => item.mainProteins == null ? '정보 없음' : item.mainProteins.length === 0 ? '원재료 목록에 고기 · 생선 없음' : item.mainProteins.join(' · ')

export default function ComparePage() {
  const [params] = useSearchParams()
  const dog = params.get('dog')
  const [kind, setKind] = useState<CompareKind>('feed')
  const [sort, setSort] = useState<CompareSort>('popularity')
  const [dir, setDir] = useState<SortDir>(DEFAULT_DIR.popularity)
  const [basis, setBasis] = useState<NutrientBasis>('asFed')
  const [stage, setStage] = useState<Stage | null>(null)
  const [size, setSize] = useState<Size | null>(null)
  const [exclude, setExclude] = useState<string[]>([])
  const [hideUnknown, setHideUnknown] = useState(false)
  // 공식 제품 문서(createdBy "official")가 있으면 「기록하기」가 그 제품으로 바로 간다. 없으면 이름으로 검색해 둔 기록 화면
  const [official, setOfficial] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    let active = true
    getDocs(query(collection(db, 'foods'), where('createdBy', '==', OFFICIAL_CREATOR)))
      .then(snap => { if (active) setOfficial(new Map(snap.docs.map(d => [String(d.data().nameKey ?? ''), d.id]))) })
      .catch(() => { /* 못 읽어도 이름 검색으로 간다 */ })
    return () => { active = false }
  }, [])
  // 기준을 바꾸면 방향은 그 기준의 처음 방향으로 (순위 1위부터 · 가격 낮은 것부터 · 성분 많은 것부터)
  function changeSort(next: CompareSort) {
    setSort(next)
    setDir(DEFAULT_DIR[next])
  }
  // 간식은 열량 표기가 없는 게 많다 — 1,000kcal당 가격을 아는 간식이 하나도 없으면 kg당 가격으로 바꾼다
  function changeKind(next: CompareKind) {
    setKind(next)
    // 빼고 볼 원료는 종류마다 칩이 달라서, 새 종류에 없는 원료는 풀어 둔다 (안 보이는 칩이 목록을 거르지 않게)
    const opts = proteinOptions(COMPARE_ITEMS, next)
    setExclude(ex => ex.filter(p => opts.includes(p)))
    if (sort === 'pricePer1000kcal' && !COMPARE_ITEMS.some(i => i.kind === next && i.pricePer1000kcal != null)) changeSort('pricePerKg')
  }
  const filter: CompareFilter = { lifeStage: stage, size, exclude, hideUnknown }
  const filtering = stage != null || size != null || exclude.length > 0
  const allOfKind = sortCompare(COMPARE_ITEMS, kind, sort, { dir, basis })
  const items = filterCompare(allOfKind, filter)
  // 11/29 P5: 20줄씩. 종류·기준·방향·거르기를 바꾸면 다시 처음 20줄부터
  const view = [kind, sort, dir, basis, stage, size, exclude.join(','), hideUnknown].join('|')
  const [more, setMore] = useState({ view: '', n: COMPARE_PAGE_SIZE })
  // 「조건 더 고르기」 — 펼친 채로 조건을 바꿔도 저절로 닫히지 않게 직접 기억한다
  const [optsOpen, setOptsOpen] = useState(false)
  const limit = more.view === view ? more.n : COMPARE_PAGE_SIZE
  const shown = items.slice(0, limit)
  const proteins = proteinOptions(COMPARE_ITEMS, kind)
  const toggleExclude = (p: string) => setExclude(ex => ex.includes(p) ? ex.filter(x => x !== p) : [...ex, p])
  const clearFilter = () => { setStage(null); setSize(null); setExclude([]); setHideUnknown(false) }
  const filterSummary = [stage && LIFE_STAGE_LABEL[stage], size && SIZE_LABEL[size], ...exclude.map(p => `${p} 빼기`)].filter(Boolean).join(' · ')
  const dates = priceDateRange(COMPARE_ITEMS)
  const popDates = popularityDateRange(COMPARE_ITEMS)
  const popFeed = COMPARE_ITEMS.find(i => i.kind === 'feed')?.popularity
  const popTreat = COMPARE_ITEMS.find(i => i.kind === 'treat')?.popularity
  const nutrientSort = sort === 'crudeProtein' || sort === 'crudeFat'
  const recordLink = (item: CompareItem) => {
    const id = official.get(foodNameKey(item.productName))
    return `/records/new?${new URLSearchParams({ ...(dog ? { dog } : {}), ...(id ? { food: id } : { q: item.productName }) })}`
  }
  const key = shortLabel(sort, basis)
  return <AppLayout title={COMPARE_TITLE} pet={dogCompare}>
    <FoodsTabs />
    <p className="muted small lead">고정 목록을 고른 숫자 하나로 줄 세운 순서예요. 번호는 그 숫자의 순서일 뿐이에요.</p>
    {/* 11/27 A7: 구매처 제휴 링크 고지 — 화면 첫 부분(공정위 심사지침 「제목 또는 첫 부분」). 지금 보이는 제품에 링크가 없으면 안 뜬다 */}
    <BuyDisclosure items={items} />
    <details className="basis small" aria-label="어떻게 골랐나요">
      <summary>어떻게 골랐나요</summary>
      <ul>{COMPARE_METHOD.criteria.map(c => <li key={c}>{c}</li>)}</ul>
      {dates && <p className="num">가격 조사일: {dates.from === dates.to ? dates.from : `${dates.from} ~ ${dates.to}`}</p>}
      {popDates && popFeed && <p className="num">판매 순위: {popFeed.source} · {popDates.from === popDates.to ? popDates.from : `${popDates.from} ~ ${popDates.to}`} 기준{popFeed.checkedAt && ` (${popFeed.checkedAt} 확인)`}
        {popFeed.url && <> · <a className="link" href={popFeed.url} target="_blank" rel="noopener noreferrer">사료 순위</a></>}
        {popTreat?.url && <> · <a className="link" href={popTreat.url} target="_blank" rel="noopener noreferrer">간식 순위</a></>}</p>}
      {COMPARE_METHOD.sources.length > 0 && <p className="muted">기준 출처: {COMPARE_METHOD.sources.map((s, i) => <span key={s.url}>{i > 0 && ' · '}<a className="link" href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></span>)}</p>}
      <p className="muted">많이 팔린 순서는 제품의 좋고 나쁨과 상관없어요. 개의 건강 상태나 질병에 맞춰 고른 목록도 아니에요. 병원에서 정해 준 사료가 있다면 그 사료가 먼저예요.</p>
    </details>
    <Card>
      <Segmented label="사료 · 간식 고르기" value={kind} onChange={changeKind} options={[{ value: 'feed', label: '사료' }, { value: 'treat', label: '간식' }]} />
      <Field label="줄 세우는 기준"><select value={sort} onChange={e => changeSort(e.target.value as CompareSort)}>
        {SORTS.map(k => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
      </select></Field>
      {/* 11/25 폰에서 「오름차순 · 순위 높은 순」이 두 줄로 접혀서 방향 이름만 — 「가격 낮은 순」 자체가 오름차순이라는 뜻 */}
      <div className="compare-toggle" role="group" aria-label="줄 세우는 방향">
        <Segmented value={dir} onChange={setDir} options={[{ value: 'asc', label: DIR_LABEL[sort].asc }, { value: 'desc', label: DIR_LABEL[sort].desc }]} />
      </div>
      {/* 12/5 읽기 편하게 (폰 13장 → 조건은 한 번 접고, 제품은 이름 · 고른 숫자만 보이고 나머지는 「자세히」): 자주 바꾸는 종류 · 기준 · 방향만 늘 보인다 */}
      <details className="fold compare-opts" open={optsOpen} onToggle={e => setOptsOpen(e.currentTarget.open)}>
        <summary>조건 더 고르기{filtering && <span className="muted">{filterSummary}</span>}</summary>
        <div className="stack fold-body">
        <div className="compare-toggle" role="group" aria-label="성분 숫자 보기">
          <Segmented value={basis} onChange={setBasis} options={[{ value: 'asFed', label: '봉투 그대로' }, { value: 'dm', label: '수분 뺀 값(건물 기준)' }]} />
        </div>
        <p className="muted small compare-def">{CRUDE_DEF}</p>
        {basis === 'dm' && <p className="muted small compare-def">{DM_NOTE}</p>}
        <div className="compare-filters" role="group" aria-label="제품 고르기">
          <div className="compare-filter-row">
            <span className="compare-filter-name">생애주기</span>
            <div className="chips compare-chips" role="group" aria-label="생애주기">{STAGES.map(k => <button type="button" key={k} aria-pressed={stage === k} onClick={() => setStage(stage === k ? null : k)}>{LIFE_STAGE_LABEL[k]}</button>)}</div>
          </div>
          <div className="compare-filter-row">
            <span className="compare-filter-name">크기</span>
            <div className="chips compare-chips" role="group" aria-label="크기">{SIZES.map(k => <button type="button" key={k} aria-pressed={size === k} onClick={() => setSize(size === k ? null : k)}>{SIZE_LABEL[k]}</button>)}</div>
          </div>
          {proteins.length > 0 && <div className="compare-filter-row">
            <span className="compare-filter-name">빼고 볼 원료</span>
            {/* 원료가 많아(사료 20개 안팎) 폰에서 여러 줄로 쌓이지 않게 옆으로 넘기는 한 줄 */}
            <div className="chips compare-chips compare-chips-scroll" role="group" aria-label="빼고 볼 원료" tabIndex={0}>{proteins.map(p => <button type="button" key={p} aria-pressed={exclude.includes(p)} onClick={() => toggleExclude(p)}>{p} 빼기</button>)}</div>
          </div>}
          <div className="compare-filter-foot">
            <label className="compare-hide"><input type="checkbox" checked={hideUnknown} disabled={!filtering} onChange={e => setHideUnknown(e.target.checked)} /> 모르는 제품 숨기기</label>
            {filtering && <button type="button" className="link-btn" onClick={clearFilter}>조건 지우기</button>}
          </div>
          <p className="muted small compare-def">제조사 페이지에 적힌 것만 옮겼어요. 원료는 원재료 목록에 이름이 나온 고기 · 생선 · 조개예요. 봉투 표기와 다를 수 있으니 사기 전에 봉투를 확인해 주세요.</p>
        </div>
        </div>
      </details>
      <p className="muted small" role="status">{items.length}개{filtering ? ` (전체 ${allOfKind.length}개 중 · ${filterSummary})` : ''} · {SORT_LABEL[sort]} {DIR_LABEL[sort][dir]}{nutrientSort && basis === 'dm' ? ' · 수분 뺀 값' : ''} · {sort === 'popularity' ? '순위 밖 제품은 맨 뒤' : '숫자가 없는 제품은 맨 뒤'}</p>
      {items.length === 0 ? <EmptyState title={filtering ? '고른 조건에 맞는 제품이 없어요.' : '아직 비교할 제품이 없어요.'} /> : <><ol className="food-management foods-list compare-list" aria-label="비교 목록">{shown.map(item => <li key={item.id} className="food-row">
        <FoodIcon kind={item.kind} name={item.productName} size={44} />
        <div className="food-row-main">
          <b className="break">{item.productName}</b> {item.prescription && <Badge>처방식</Badge>} {isExampleCompare(item) && <Badge>예시</Badge>}
          {filtering && (() => { const r = filterMatch(item, filter); return r.match === 'unknown' && <Badge>{r.unknown.map(f => FIELD_LABEL[f]).join(' · ')} 정보 없음</Badge> })()}
          <p className="muted small">{item.brand}</p>
          <p className="compare-key num"><span className="muted">{key}</span> <b>{sortValue(item, sort, basis)}</b></p>
          <details className="fold compare-more">
            <summary>자세히 <span className="sr-only">— {item.productName}</span></summary>
            <div className="stack fold-body">
              <p className="small num compare-rest">{([
                [POP_SHORT, rankText(item)],
                ['1,000kcal당', per1000(item)],
                ['kg당', won(item.pricePerKg)],
                [shortLabel('crudeProtein', basis), pct(compareValue(item, 'crudeProtein', basis))],
                [shortLabel('crudeFat', basis), pct(compareValue(item, 'crudeFat', basis))],
                ['열량', item.kcalPerKg == null ? '미표기' : `${item.kcalPerKg} kcal/kg`],
              ] as const).filter(([k]) => k !== key).map(([k, v]) => <span key={k}>{k} {v}</span>)}</p>
              <p className="small compare-meta"><span><span className="muted">대상</span> {stageText(item)} · {sizeText(item)}</span> <span><span className="muted">원료</span> {proteinText(item)}</span></p>
              <p className="muted small num">{item.priceSource.packSize} {won(item.priceSource.price)} ({item.priceSource.date} 조사)</p>
              {/* 11/29 점검 H2: 조단백·조지방 두 숫자만 본 비교라는 게 줄 안에서 보이게. 처방식·간식은 안 그린다 (meetsLine 이 null) */}
              {(() => { const line = meetsLine(item); return line && <p className="muted small num compare-meets">{line}</p> })()}
              <p className="small"><a className="link" href={item.priceSource.url} target="_blank" rel="noopener noreferrer">가격 출처</a> · <a className="link" href={item.nutritionSource.url} target="_blank" rel="noopener noreferrer">성분 출처</a>
                {item.ingredientsSource && item.ingredientsSource.url !== item.nutritionSource.url && <> · <a className="link" href={item.ingredientsSource.url} target="_blank" rel="noopener noreferrer">원료 출처</a></>}</p>
              <BuyRow item={item} />
            </div>
          </details>
        </div>
        <div className="food-management-actions food-row-actions"><Link className="btn btn-secondary" aria-label={`${item.productName} 기록하기`} to={recordLink(item)}>기록하기</Link></div>
      </li>)}</ol>
      {items.length > shown.length && <Button variant="secondary" block onClick={() => setMore({ view, n: limit + COMPARE_PAGE_SIZE })}>더 보기 ({shown.length} / {items.length}개)</Button>}</>}
    </Card>
  </AppLayout>
}
