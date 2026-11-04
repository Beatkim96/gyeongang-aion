// 「추정」 뱃지 옆 한 줄 — 봉투에 열량이 없어 성분으로 계산했을 때 어떤 식인지 밝힌다 (2026-10-30 기능 4차 A).
// 식 자체는 shared/nutrition.ts estimateKcalPerKg. 여기는 문구만.
export const ESTIMATE_NOTE = '국내 영양표준(국립축산과학원 2024)에 실린 NRC 식으로 계산'

export default function EstimateNote() {
  return <span className="muted small">{ESTIMATE_NOTE}</span>
}
