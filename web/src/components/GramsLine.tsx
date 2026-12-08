// 「이 제품으로만 채우면 하루 몇 g」 한 줄. 계산 결과일 뿐 권하는 말이 아니라서 권하는 말투는 쓰지 않는다.
// 간식에는 붙이지 않는다 — 간식으로 하루를 채우라는 말로 읽힌다. 호출하는 쪽이 사료인지 먼저 확인한다
import { gramsPerDay } from '@shared/nutrition'
import EstimateNote from './EstimateNote'
import { Badge } from './ui'

export default function GramsLine({ kcalPerDay, kcalPerKg, estimated }: { kcalPerDay: number; kcalPerKg: number | null | undefined; estimated: boolean }) {
  const grams = gramsPerDay(kcalPerDay, kcalPerKg)
  if (grams == null) return null
  return <div className="stack" style={{ gap: 4 }}>
    <p className="num" data-testid="grams-line">하루 권장 {kcalPerDay} kcal 를 이 제품으로만 채우면 약 {grams} g {estimated && <Badge>추정</Badge>}</p>
    {estimated && <p><EstimateNote /></p>}
    {/* 11/29 점검 L5: 근거 문서 6절 4요소 — 「참고값」 낱말 · 임신·수유·치료 중 안내 */}
    <p className="muted small">참고값이에요. 간식이나 다른 것을 주면 그만큼 줄어요. 봉투의 급여 안내와 다를 수 있고, 병원에서 정해 준 양이 있다면 그 양이 먼저예요. 임신 · 수유 중이거나 치료 중이면 병원에서 정한 양을 따라 주세요.</p>
  </div>
}
