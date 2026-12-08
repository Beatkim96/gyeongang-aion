// 받은 초대 코드로 합류 (2026-12-08 「내 정보」에서 「강아지 등록」 화면으로 옮김 — 코드를 받은 사람이 하려는 일은 강아지 추가라서).
// 처음엔 한 줄(「초대 코드 넣기」)만 — 대부분은 새로 등록하러 온 사람이라 등록 칸을 가리지 않게. 누르면 칸이 열린다.
// 로직은 MePage 에 있던 그대로: 서버 joinDog → 내 목록에 들어온 걸 확인한 뒤 그 강아지의 오늘 화면으로.
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { callable } from '../firebase'
import { waitForMyDog } from '../lib/createDog'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { Button, ErrorText, Field } from './ui'

export default function JoinDogForm() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [inviteCode, setInviteCode] = useState('')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function join(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!/^[A-Z0-9]{6}$/.test(inviteCode)) { setError('대문자·숫자 6자리 코드를 입력해 주세요.'); return }
    setBusy(true); setError('')
    try {
      const joinDog = callable<{ inviteCode: string }, { dogId: string; name: string }>('joinDog')
      const { data } = await joinDog({ inviteCode })
      if (user) await waitForMyDog(user.uid, data.dogId) // 목록에 들어온 뒤에 옮긴다 — 안 그러면 첫째 강아지로 바뀐다
      navigate(`/today?dog=${encodeURIComponent(data.dogId)}`)
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) } // 틀린 코드·횟수 초과 문구는 서버가 준다 (2026-11-29 H1 — 「없음」·「겹침」을 가르지 않는다)
  }
  if (!open) return <div className="join-dog-closed" role="group" aria-label="초대 코드로 합류">
    <span><b>가족에게 초대 코드를 받았다면</b><br /><span className="muted small">새로 등록하지 않고 같은 강아지에 합류해요.</span></span>
    <Button variant="secondary" aria-expanded={false} onClick={() => setOpen(true)}>초대 코드 넣기</Button>
  </div>
  return <form className="stack join-dog" onSubmit={join} aria-label="초대 코드로 합류">
    <h2>가족에게 초대 코드를 받았다면</h2>
    <p className="muted small">가족이 보내준 6자리 코드를 넣으면 같은 강아지를 같이 기록해요. 새로 등록하지 않아도 돼요.</p>
    <div className="join-dog-row">
      <Field label="초대 코드"><input placeholder="예: AB12CD" value={inviteCode} onChange={e => setInviteCode(e.target.value.toUpperCase())} required minLength={6} maxLength={6} pattern="[A-Z0-9]{6}" autoCapitalize="characters" /></Field>
      <Button type="submit" variant="secondary" disabled={busy}>{busy ? '합류 중…' : '가족으로 합류'}</Button>
    </div>
    <ErrorText message={error} />
  </form>
}
