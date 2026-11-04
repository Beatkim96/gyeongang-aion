// 「불편한 점 알려주기」 — 며칠 쓰는 테스트 동안 옆에 물어볼 사람이 없을 때의 통로.
// 여는 버튼은 틀(AppLayout)에 있고, 여기는 열렸을 때의 글쓰기 칸만 그린다.
import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { sendFeedback } from '../lib/feedback'
import { Button, Card, ErrorText, Field } from './ui'

export default function FeedbackPanel({ onClose }: { onClose: () => void }) {
  const { user } = useAuth()
  const location = useLocation()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!user || busy || !text.trim()) return
    setBusy(true); setError('')
    try { await sendFeedback(user.uid, text, location.pathname + location.search); setText(''); setSent(true) }
    catch { setError('보내지 못했어요. 다시 눌러 주세요.') } // 창은 닫지 않는다 — 쓴 글이 날아가면 안 된다
    finally { setBusy(false) }
  }
  return (
    <Card tone="butter">
      <h2>불편한 점 알려주기</h2>
      {sent ? <><p>고마워요. 잘 받았어요.</p><Button variant="secondary" onClick={onClose}>닫기</Button></> : <form className="stack" onSubmit={submit}>
        <Field label="어디서 막혔나요?" hint="막힌 곳, 헷갈린 말, 없어서 아쉬운 것 무엇이든요. 이 화면 주소가 같이 전달돼요."><textarea required autoFocus maxLength={1000} value={text} onChange={e => setText(e.target.value)} /></Field>
        <ErrorText message={error} />
        <div className="row"><Button type="submit" disabled={busy || !text.trim()}>{busy ? '보내는 중…' : '보내기'}</Button><Button type="button" variant="secondary" onClick={onClose}>닫기</Button></div>
      </form>}
    </Card>
  )
}
