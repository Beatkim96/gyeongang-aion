// 오늘 화면의 「자주 주는 것」 — 직접 고른 것(음식 관리) + 최근 14일에 많이 준 것, 합쳐서 최대 4개 (2026-10-17 진기 결정).
// 누르면 그 제품을 이 강아지에게 마지막으로 준 양이 채워진 기록 화면으로 간다. 바로 저장은 하지 않는다 —
// 기록은 지울 수 없어서 잘못 누른 걸 되돌릴 길이 없다. 매일 누르는 버튼이라 접지 않고 바로 보인다.
// 기록 읽기가 실패해도 오늘 화면의 본 기능을 막지 않는다 — 자동 부분만 빠지고 console.error 만 남긴다.
// 2026-10-27 기능 2차 2-a: 오늘 화면이 같은 버튼 목록으로 「남은 열량 안의 간식」 계산을 해서, 읽기(useFrequentFoods)와 그리기를 나눴다.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore'
import type { FeedRecord, Food } from '@shared/types'
import { db } from '../firebase'
import { lastAmounts, lastPieces, lastScoops, mergeFrequent, pickFrequent, type Frequent, type FrequentButton, type FrequentItem } from '../lib/frequentFoods'
import { useSavedFoods } from '../lib/savedFoods'
import { ErrorText } from './ui'
import FoodIcon from './FoodIcon'

const DAYS = 14
type Recent = { dogId: string; auto: Frequent[]; last: Map<string, number>; pieces: Map<string, number>; scoops: Map<string, number>; foods: Map<string, Food> }
export type FrequentData = { buttons: FrequentButton[]; foods: Map<string, Food>; pieces: Map<string, number>; scoops: Map<string, number>; error: string }

export function useFrequentFoods(dogId: string): FrequentData {
  const { ids: pinnedIds, hiddenIds, foods: pinnedFoods, error } = useSavedFoods()
  const [recent, setRecent] = useState<Recent | null>(null)
  useEffect(() => {
    if (!dogId) return // 오늘 화면이 강아지를 아직 못 읽었을 때
    let active = true
    // 같은 제품 문서는 한 번만 읽는다 (TodayPage 와 같은 방식)
    const foods = new Map<string, Promise<Food | null>>()
    const lookupFood = (id: string) => {
      if (!foods.has(id)) foods.set(id, getDoc(doc(db, 'foods', id)).then(snap => snap.exists() ? snap.data() as Food : null))
      return foods.get(id)!
    }
    const since = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000)
    ;(async () => {
      const snap = await getDocs(query(collection(db, 'dogs', dogId, 'records'), where('at', '>=', since), orderBy('at', 'desc'), limit(60)))
      const ids = [...new Set(snap.docs.map(d => (d.data() as FeedRecord).foodId))]
      const found = new Map(await Promise.all(ids.map(async id => [id, await lookupFood(id)] as const)))
      const items: FrequentItem[] = []
      for (const d of snap.docs) {
        const record = d.data() as FeedRecord
        const food = found.get(record.foodId)
        if (!food) continue // 제품 문서를 못 찾은 기록은 건너뛴다
        items.push({ foodId: record.foodId, amountG: record.amountG, atMs: record.at?.toDate ? record.at.toDate().getTime() : Date.now(), cancelled: record.cancelled === true, kind: food.kind, ...(typeof record.pieces === 'number' ? { pieces: record.pieces } : {}), ...(typeof record.scoops === 'number' ? { scoops: record.scoops } : {}) })
      }
      const known = new Map([...found].flatMap(([id, food]) => food ? [[id, food] as const] : []))
      if (active) setRecent({ dogId, auto: pickFrequent(items), last: lastAmounts(items), pieces: lastPieces(items), scoops: lastScoops(items), foods: known })
    })().catch(e => { console.error('자주 주는 것을 불러오지 못했어요', e); if (active) setRecent({ dogId, auto: [], last: new Map(), pieces: new Map(), scoops: new Map(), foods: new Map() }) })
    return () => { active = false }
  }, [dogId])
  const mine = recent?.dogId === dogId ? recent : null
  const foods = new Map<string, Food>([...(mine?.foods ?? []), ...pinnedFoods.map(f => [f.id, f] as const)])
  // 직접 고른 것 중 아직 제품 문서를 못 읽은 건 이름이 없으니 잠깐 빼 둔다
  const buttons = mergeFrequent(pinnedIds.filter(id => foods.has(id)), mine?.auto ?? [], mine?.last ?? new Map(), hiddenIds)
  return { buttons, foods, pieces: mine?.pieces ?? new Map(), scoops: mine?.scoops ?? new Map(), error }
}

export default function FrequentFoods({ dogId, data }: { dogId: string; data: FrequentData }) {
  const { buttons, foods, pieces: lastPiece, scoops: lastScoop, error } = data
  const manage = <Link className="link frequent-add" to={`/foods/manage?${new URLSearchParams({ dog: dogId })}`}>직접 추가</Link>
  return <div className="frequent-foods stack" style={{ gap: 8 }}>
    <div className="row" style={{ justifyContent: 'space-between' }}><h2 className="small">자주 주는 것</h2>{manage}</div>
    <ErrorText message={error} />
    {buttons.length === 0
      ? <p className="small muted">음식 관리에서 직접 추가하거나, 기록을 남기면 여기에 생겨요.</p>
      : <div className="row frequent-food-list">{buttons.map(b => {
          // 마지막에 「개」로 줬으면 「3개」로 보이고 기록 화면도 개로 시작한다 (2026-10-27 기능 2차 D)
          const pieces = b.amountG != null ? lastPiece.get(b.foodId) : undefined
          const scoops = b.amountG != null && pieces == null ? lastScoop.get(b.foodId) : undefined
          const food = foods.get(b.foodId)
          return <Link key={b.foodId} className="btn btn-secondary" data-pinned={b.pinned}
            to={`/records/new?${new URLSearchParams({ dog: dogId, food: b.foodId, ...(b.amountG != null ? { amount: String(b.amountG) } : {}), ...(pieces != null ? { pieces: String(pieces) } : {}), ...(scoops != null ? { scoops: String(scoops) } : {}) })}`}>
            <FoodIcon kind={food?.kind} name={food?.productName ?? ''} size={26} />
            <span className="break">{food?.productName}{pieces != null ? ` ${pieces}개` : scoops != null ? ` ${scoops}숟가락` : b.amountG != null && ` ${b.amountG} g`}</span></Link>
        })}</div>}
  </div>
}
