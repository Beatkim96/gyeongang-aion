// 조건으로 찾기 (2026-10-27 기능 2차 2-b) — /foods/find.
// 공용 foods 에서 사료·간식만 최대 300개 읽어 화면에서 거른다. 🔴 이름순 — 좋은 순으로 줄 세우지 않고, 「추천」이라 부르지 않는다.
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { collection, getDocs, limit, query, where } from 'firebase/firestore'
import type { Food } from '@shared/types'
import { db } from '../firebase'
import { friendlyError } from '../lib/errors'
import { findFoods, type FindKind } from '../lib/findFoods'
import { useSavedFoods } from '../lib/savedFoods'
import AppLayout from '../components/AppLayout'
import FoodsTabs from '../components/FoodsTabs'
import { OfficialBadges, SourceLink } from '../components/OfficialMark'
import { Badge, Card, EmptyState, ErrorText, Field, Loading, Segmented } from '../components/ui'

type Item = Food & { id: string }
const MAX = 300
const numOrNull = (v: string) => { const n = v.trim() === '' ? NaN : Number(v); return Number.isFinite(n) ? n : null }
const pct = (v: number | undefined) => typeof v === 'number' ? `${v}%` : '모름'

export default function FindFoodsPage() {
  const [params] = useSearchParams()
  const dog = params.get('dog')
  const { hiddenIds } = useSavedFoods()
  const [foods, setFoods] = useState<Item[] | null>(null)
  const [error, setError] = useState('')
  const [kind, setKind] = useState<FindKind>('all')
  const [minProtein, setMinProtein] = useState('')
  const [maxFat, setMaxFat] = useState('')
  const [kcalOnly, setKcalOnly] = useState(false)
  useEffect(() => {
    let active = true
    getDocs(query(collection(db, 'foods'), where('kind', 'in', ['feed', 'treat']), limit(MAX)))
      .then(snap => { if (active) setFoods(snap.docs.map(d => ({ ...d.data() as Food, id: d.id }))) })
      .catch(e => { if (active) setError(friendlyError(e)) })
    return () => { active = false }
  }, [])
  const items = foods ? findFoods(foods, { kind, minProtein: numOrNull(minProtein), maxFat: numOrNull(maxFat), kcalOnly }, hiddenIds) : null
  const recordLink = (id: string) => `/records/new?${new URLSearchParams({ ...(dog ? { dog } : {}), food: id })}`
  return <AppLayout title="조건으로 찾기">
    <FoodsTabs />
    <Card tone="butter"><p className="small">다른 사용자가 성분표로 등록한 숫자예요. 봉투에서 한 번 더 확인해 주세요.</p><p className="small">「제조사 표기」가 붙은 제품은 제조사 공식 페이지의 표기를 옮긴 숫자예요.</p></Card>
    <Card>
      <Segmented value={kind} onChange={setKind} options={[{ value: 'all', label: '전체' }, { value: 'feed', label: '사료' }, { value: 'treat', label: '간식' }]} />
      <div className="grid2">
        <Field label="조단백 (% 이상)"><input type="number" inputMode="decimal" min="0" max="100" step="any" value={minProtein} onChange={e => setMinProtein(e.target.value)} /></Field>
        <Field label="조지방 (% 이하)"><input type="number" inputMode="decimal" min="0" max="100" step="any" value={maxFat} onChange={e => setMaxFat(e.target.value)} /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={kcalOnly} onChange={e => setKcalOnly(e.target.checked)} />열량 정보 있는 것만</label>
    </Card>
    <ErrorText message={error} />
    <Card>
      {!items ? !error && <Loading /> : <>
        <p className="muted small" role="status">{items.length}개 · 이름 가나다순{foods && foods.length >= MAX ? ` · 등록된 제품 중 ${MAX}개까지만 봤어요` : ''}</p>
        {items.length === 0 ? <EmptyState title="조건에 맞는 제품이 없어요." /> : <ul className="food-management" aria-label="찾은 제품 목록">{items.map(food => {
          const energy = food.kcalPerKg ?? food.kcalEstimated
          return <li key={food.id}>
            <div>
              <b className="break">{food.productName}</b> <OfficialBadges food={food} />
              <p className="muted small num">{food.kind === 'feed' ? '사료' : '간식'} · 조단백 {pct(food.crudeProtein)} · 조지방 {pct(food.crudeFat)} · {energy == null ? '열량 정보 없음' : `${energy} kcal/kg`} {energy != null && food.kcalPerKg == null && <Badge>추정</Badge>}</p>
              <SourceLink food={food} />
            </div>
            <div className="food-management-actions"><Link className="btn btn-secondary" aria-label={`${food.productName} 기록하기`} to={recordLink(food.id)}>기록하기</Link></div>
          </li>
        })}</ul>}
      </>}
    </Card>
  </AppLayout>
}
