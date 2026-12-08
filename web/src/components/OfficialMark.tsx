// 공식 제품 표시 (2026-10-28 기능 3차 5) — 제조사 공식 표기를 옮겨 넣은 제품(createdBy "official")에 「제조사 표기」,
// 처방식이면 「처방식」. 🔴 어떤 질병용인지는 적지 않는다 (사료 효능 표현 금지). 인기·순위 표시도 하지 않는다.
import { OFFICIAL_CREATOR, type Food } from '@shared/types'
import { Badge } from './ui'

type Marked = Pick<Food, 'createdBy' | 'prescription' | 'sourceUrl' | 'sourceCheckedAt'>

export const PRESCRIPTION_LINE = '수의사 처방에 따라 먹이는 사료예요. 양은 수의사 지시를 따르세요.'

export const isOfficial = (food: Marked) => food.createdBy === OFFICIAL_CREATOR

/** 이름 옆 뱃지 — 공식이 아니고 처방식도 아니면 아무것도 안 그린다 */
export function OfficialBadges({ food }: { food: Marked }) {
  if (!isOfficial(food) && food.prescription !== true) return null
  return <>
    {isOfficial(food) && <Badge tone="accent">제조사 표기</Badge>}
    {food.prescription === true && <Badge>처방식</Badge>}
  </>
}

/** 작은 출처 링크 — https 주소일 때만 */
export function SourceLink({ food }: { food: Marked }) {
  if (!isOfficial(food) || typeof food.sourceUrl !== 'string' || !/^https:\/\//.test(food.sourceUrl)) return null
  return <a className="link small" href={food.sourceUrl} target="_blank" rel="noopener noreferrer">출처: 제조사 페이지{food.sourceCheckedAt && <> <span style={{ whiteSpace: 'nowrap' }}>({food.sourceCheckedAt} 확인)</span></>}</a>
}
