// 홈 「다음 접종」 (2026-11-25 멘토 요청) — 기록이 있는 백신 중 예정일이 14일 안이거나 지난 것이 있을 때만 보인다.
// 🔴 날짜 사실만: 「종합백신 추가 접종 예정일이 3일 남았어요」. 맞히라는 말 · 늦었다는 판정 없음
// 계산은 @shared/vaccines dueVaccines (서버 알림 vaccineTick 과 같은 식). 못 읽으면 그냥 안 보인다 — 홈의 다른 부분을 막지 않게
import { useEffect, useState } from 'react'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { dueText, dueVaccines, type VaccineDose } from '@shared/vaccines'
import { db } from '../firebase'
import { seoulDate } from '../lib/today'
import { Card, LinkButton } from './ui'

export const VACCINE_HOME_DAYS = 14

export default function VaccineDueCard({ dogId, birthYm, date }: { dogId: string; birthYm: string; date?: string }) {
  const [doses, setDoses] = useState<{ dogId: string; list: VaccineDose[] } | null>(null)
  useEffect(() => {
    return onSnapshot(query(collection(db, 'dogs', dogId, 'vaccines'), orderBy('at', 'desc'), limit(200)),
      snap => setDoses({ dogId, list: snap.docs.map(d => d.data() as VaccineDose) }),
      () => setDoses(null))
  }, [dogId])
  if (!doses || doses.dogId !== dogId) return null
  const due = dueVaccines(birthYm, doses.list, date ?? seoulDate(), VACCINE_HOME_DAYS)
  if (due.length === 0) return null
  return <Card tone="butter" className="vaccine-due">
    <div className="stack" style={{ gap: 8 }} role="group" aria-label="다음 접종">
      <h2>다음 접종</h2>
      <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{due.map(d => <li key={d.vaccineId} className="num">{dueText(d.name, d.daysLeft)} ({d.due})</li>)}</ul>
      <div className="row"><LinkButton variant="secondary" to={`/dogs/${encodeURIComponent(dogId)}/vaccines`}>예방접종 보기</LinkButton></div>
    </div>
  </Card>
}
