// 사람 음식 경고. 🔴 사료·간식 제품명에는 쓰지 않는다 (「포도씨유」 같은 이름이 걸린다).
import { findToxic, NOT_IN_LIST_MESSAGE, type ToxicFood } from '@shared'
import { Badge } from './ui'

// recording: 기록 화면에서 쓸 때만 「열량 대신 경고」 설명을 붙인다 (목록 화면의 검색에서는 열량 얘기가 뜬금없다)
// toxic: 사람 음식 목록에서 고른 품목이 위험 식품에 연결돼 있으면 그 항목 (2026-10-30 기능 4차 D). 없으면 이름으로 찾는다
export default function FoodWarning({ name, toxic, recording = false }: { name: string; toxic?: ToxicFood | null; recording?: boolean }) {
  if (!name.trim()) return null
  const warning = toxic ?? findToxic(name)
  if (!warning) return <p className="muted small">{NOT_IN_LIST_MESSAGE}</p>
  return (
    <div className={`warn warn-${warning.level}`} role="status">
      <div className="row"><Badge tone={warning.level}>{warning.level === 'toxic' ? '독성' : '주의'}</Badge><b>{warning.name}</b></div>
      <p>{warning.note}</p>
      {/* 「기록만 해 두면 된다」로 읽히지 않게 — 수의사에게 묻는 게 먼저다 (2026-10-14 스펙 6절 점검). 묻으라는 안내는 진단이 아니다 */}
      <p className="small"><b>이미 먹었다면 수의사에게 문의하세요.</b></p>
      {recording && <p className="muted small">열량 대신 경고를 보여드려요. 기록해 두면 가족도 볼 수 있어요.</p>}
    </div>
  )
}
