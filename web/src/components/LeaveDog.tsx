// 강아지 등록 제거 (2026-11-19 진기 · 2026-11-26 진기 결정으로 바뀜) — 정보 고치기 화면 맨 아래. 세 갈래:
//  1) 관리자가 아닌 가족: 내 목록(users.dogs)과 가족 명단(dogs.members)에서 나만 빠진다. 가족은 계속 쓴다.
//     서버 leaveDog 이 한 번에 — 내가 켠 자동 급여는 관리자에게 넘기고 내 기록 알림도 지운다 (2026-11-29 점검 B4, 예전엔 화면 writeBatch)
//  2) 관리자(members[0])인데 가족이 있음: 못 빠진다 — 그 강아지의 「가족」 화면에서 먼저 관리자를 넘긴다 (규칙도 막는다). 자동 이어받기 없음
//  3) 혼자: 강아지를 완전히 지운다 — 서버 deleteDog 이 기록·체중·산책·접종·숟가락·병원 기록과 서류 파일·알림까지 지운다.
//     되돌릴 수 없어서 두 번 묻고, 두 번째는 강아지 이름을 똑같이 적어야 눌린다. 예시 강아지도 같다
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { callable } from '../firebase'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { Button, ErrorText, Field } from './ui'

const deleteDog = callable<{ dogId: string }, { ok: boolean }>('deleteDog', { timeout: 300_000 })
const leaveDog = callable<{ dogId: string }, { ok: boolean }>('leaveDog')

export default function LeaveDog({ dogId, name, members }: { dogId: string; name: string; members: string[] }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!user) return null
  const manager = members[0] === user.uid
  const alone = members.length === 1 && manager
  async function leave() {
    if (!user || busy) return
    setBusy(true); setError('')
    try {
      await leaveDog({ dogId })
      navigate('/dogs', { replace: true })
    } catch (e) { setError(friendlyError(e)); setBusy(false) }
  }
  async function remove() {
    if (busy || typed.trim() !== name.trim()) return
    setBusy(true); setError('')
    try { await deleteDog({ dogId }); navigate('/dogs', { replace: true }) } catch (e) { setError(friendlyError(e)); setBusy(false) }
  }
  const cancel = () => { setStep(0); setTyped('') }
  return <div className="stack leave-dog" role="group" aria-label="강아지 등록 제거">
    {step === 0
      ? <button type="button" className="link-btn leave-dog-open" onClick={() => setStep(1)}>강아지 등록 제거</button>
      : manager && !alone
        ? <>
          <p className="small"><b>{name}</b>의 관리자는 나예요. 함께하는 가족이 있어서 먼저 관리자를 넘겨야 내 목록에서 뺄 수 있어요.</p>
          <div className="row">
            <Button variant="secondary" onClick={cancel}>취소</Button>
            <Link className="btn btn-secondary" to={`/dogs/${encodeURIComponent(dogId)}/family`}>「가족」에서 관리자 넘기기</Link>
          </div>
        </>
        : !alone
          ? <>
            <p className="small"><b>{name}</b>을(를) 내 목록에서 뺄까요? 가족 목록에는 그대로 남아 가족은 계속 쓸 수 있어요.</p>
            <div className="row">
              <Button variant="secondary" disabled={busy} onClick={cancel}>취소</Button>
              <Button className="btn-danger-soft" disabled={busy} onClick={leave}>{busy ? '빼는 중…' : '내 목록에서 빼기'}</Button>
            </div>
          </>
          : step === 1
            ? <>
              <p className="small"><b>{name}</b>을(를) 혼자 쓰고 있어요. 빼면 강아지가 <b>완전히 지워져요</b> — 먹은 기록 · 체중 · 산책 · 예방접종 · 병원 기록과 올린 서류 사진·PDF 가 모두 바로 삭제되고 되돌릴 수 없어요.</p>
              <div className="row">
                <Button variant="secondary" onClick={cancel}>취소</Button>
                <Button className="btn-danger-soft" onClick={() => setStep(2)}>계속</Button>
              </div>
            </>
            : <>
              <p className="small">정말 지우려면 강아지 이름 <b className="break">{name}</b>을(를) 똑같이 적어 주세요.</p>
              <Field label="강아지 이름 확인"><input value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" /></Field>
              <div className="row">
                <Button variant="secondary" disabled={busy} onClick={cancel}>취소</Button>
                <Button className="btn-danger-soft" disabled={busy || typed.trim() !== name.trim()} onClick={() => void remove()}>{busy ? '지우는 중…' : '완전히 지우기'}</Button>
              </div>
            </>}
    <ErrorText message={error} />
  </div>
}
