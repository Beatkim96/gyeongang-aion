// 가족 알림 켜기·끄기 (2026-10-28 기능 3차 2) — 「우리 강아지」 화면. 가족이 2명 이상인 강아지가 있으면 강조.
// 🔴 문구는 사실만 — 무엇이 언제 오는지. 받으라고 권하지 않는다.
import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { currentPushState, disablePush, enablePush, type PushState } from '../lib/push'
import { Button, Card, ErrorText } from './ui'

export default function PushToggle({ family }: { family: boolean }) {
  const { user } = useAuth()
  const [state, setState] = useState<PushState>(() => (user ? currentPushState(user.uid) : 'off'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!user) return null
  async function run(fn: (uid: string) => Promise<PushState>) {
    if (!user || busy) return
    setBusy(true); setError('')
    try { setState(await fn(user.uid)) } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  return <Card tone={family && state === 'off' ? 'butter' : 'plain'}>
    <div className="stack" style={{ gap: 8 }} role="group" aria-label="가족 알림">
      <h2>가족 알림</h2>
      <p className="muted small">가족이 사료 · 간식 · 사람 음식 · 산책을 기록하면 이 폰으로 알림이 와요. 폰(브라우저)마다 한 번씩 켜야 해요.</p>
      {state === 'needInstall' && <p className="small">아이폰은 홈 화면에 추가한 뒤, 홈 화면의 견강하게에서 알림을 켤 수 있어요. 아래 「홈 화면에 추가」를 먼저 해 주세요.</p>}
      {state === 'unsupported' && <p className="small">이 브라우저에서는 알림을 받을 수 없어요.</p>}
      {state === 'denied' && <p className="small">이 사이트의 알림이 차단돼 있어요. 브라우저 설정에서 알림을 허용하면 켤 수 있어요.</p>}
      {state === 'off' && <Button block variant={family ? 'primary' : 'secondary'} disabled={busy} onClick={() => run(enablePush)}>{busy ? '켜는 중…' : '알림 받기'}</Button>}
      {state === 'on' && <>
        <p className="small" role="status">이 폰에서 가족 알림을 받고 있어요.</p>
        <Button block variant="secondary" disabled={busy} onClick={() => run(disablePush)}>{busy ? '끄는 중…' : '알림 끄기'}</Button>
      </>}
      <ErrorText message={error} />
    </div>
  </Card>
}
