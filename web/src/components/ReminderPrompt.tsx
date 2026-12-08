// 첫 기록을 남기고 홈으로 돌아왔을 때 한 번 — 「알람 켤까요?」 (2026-11-25 진기 요청, 진기 글은 「킬까요」 → 표준 「켤까요」)
// 보이는 조건: 기록 화면에서 방금 저장(location.state.recorded) · 이 강아지 기록이 딱 1개 · 내 기록 알림 없음 · 이 기기에서 닫은 적 없음.
// 「알람 설정」 → 내 정보의 기록 알림(그 강아지 · 시각 고르기 펼친 채). 「안 켤게요」 → 이 강아지는 이 기기에서 다시 안 묻는다.
// ⚠️ 진기 안은 「괜찮아요」였지만 e2e 의 판정 문구 검사(JUDGE)가 「괜찮아요」를 막는다 (스펙 6절 — 「안전하다」로 읽힐 수 있어서). 그래서 「안 켤게요」
// 🔴 문구는 사실만 — 기록을 「꼭 하라」고 권하지 않는다 (ReminderCard 와 같은 선)
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { collection, doc, getDoc, getDocs, limit, query } from 'firebase/firestore'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { markPromptDone, readPromptDone, reminderSetupPath, shouldShowPrompt } from '../lib/reminderPrompt'
import { Button, Card } from './ui'

export default function ReminderPrompt({ dogId }: { dogId: string }) {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const justRecorded = (location.state as { recorded?: boolean } | null)?.recorded === true
  const [facts, setFacts] = useState<{ dogId: string; recordCount: number; hasReminder: boolean } | null>(null)
  const [done, setDone] = useState(readPromptDone)

  useEffect(() => {
    // 방금 기록한 게 아니거나 이미 닫았으면 읽지도 않는다
    if (!user || !dogId || !justRecorded || done.includes(dogId)) return
    let active = true
    Promise.all([
      getDocs(query(collection(db, 'dogs', dogId, 'records'), limit(2))), // 1개인지만 알면 돼서 2개까지
      getDoc(doc(db, 'reminders', `${user.uid}_${dogId}`)),
    ]).then(([records, reminder]) => {
      if (active) setFacts({ dogId, recordCount: records.size, hasReminder: reminder.exists() })
    }).catch(() => { /* 못 읽으면 그냥 안 보인다 — 홈의 다른 부분을 막지 않게 */ })
    return () => { active = false }
  }, [user?.uid, dogId, justRecorded])

  const show = facts?.dogId === dogId && shouldShowPrompt({ justRecorded, dogId, recordCount: facts.recordCount, hasReminder: facts.hasReminder, done })
  if (!show) return null
  const close = () => { markPromptDone(dogId); setDone(readPromptDone()) }
  const setUp = () => { close(); navigate(reminderSetupPath(dogId)) }

  return <Card tone="butter" className="reminder-prompt">
    <div className="stack" style={{ gap: 8 }} role="group" aria-label="알람 제안">
      <h2>알람 켤까요?</h2>
      <p className="small">기록이 없을 때 정한 시각에 한 번 알려 드려요.</p>
      <div className="row">
        <Button onClick={setUp}>알람 설정</Button>
        <Button variant="secondary" onClick={close}>안 켤게요</Button>
      </div>
    </div>
  </Card>
}
