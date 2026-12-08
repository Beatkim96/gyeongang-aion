// 계정 삭제(탈퇴) — /me/delete 화면 (2026-12-08 「내 정보」 맨 아래에서 옮김 · 도움말의 「내 정보를 지우려면?」에서 들어온다. 처음 만든 건 2026-11-29 법 점검 M8). 서버 deleteAccount (functions/src/account.ts) 가 지운다.
// 되돌릴 수 없어서 두 단계: ① 무엇이 지워지고 무엇이 남는지 읽기 → ② 내 이메일(또는 이름)을 똑같이 적어야 단추가 눌린다.
// 관리자인 강아지에 가족이 있으면 서버가 막는다 — 먼저 그 강아지의 「가족」 화면에서 관리자를 넘긴다 (자동으로 넘기지 않음. 이유는 family.ts accountPlan)
import { useState } from 'react'
import { callable } from '../firebase'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { forgetLocalPush } from '../lib/push'
import type { OwnedDog } from '../lib/dogs'
import { Button, Card, ErrorText, Field } from './ui'

/** 내가 올린 병원 서류 — 서버 vetDocsChoice 와 같은 값 */
type VetDocsChoice = 'delete' | 'keep'

const deleteAccount = callable<{ confirm: string; vetDocs: VetDocsChoice }, { ok: boolean }>('deleteAccount', { timeout: 540_000 }) // 기본 70초로는 기록이 많을 때 화면만 먼저 실패한다

/** 확인 칸 — 서버 confirmMatches 와 같은 규칙 (이메일은 대소문자 무시, 앞뒤 공백 무시) */
export function confirmOk(typed: string, email: string | null | undefined, name: string | null | undefined): boolean {
  const t = typed.trim()
  if (!t) return false
  return (!!email && t.toLowerCase() === email.trim().toLowerCase()) || (!!name && t === name.trim())
}

export default function DeleteAccount({ dogs }: { dogs: OwnedDog[] }) {
  const { user, signOut } = useAuth()
  const [step, setStep] = useState<0 | 1>(0)
  const [typed, setTyped] = useState('')
  const [vetDocs, setVetDocs] = useState<VetDocsChoice>('delete') // 기본 「지우기」 — 서류엔 이름·주소가 있을 수 있다 (2026-11-29 진기)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [keptBefore, setKeptBefore] = useState(false) // 「남기기」로 했다가 실패한 적이 있다
  if (!user) return null
  const uid = user.uid
  // 미리 알려 줄 수 있는 막힘 — 관리자인데 가족이 있는 강아지 (서버도 같은 걸 본다)
  const blocked = dogs.filter(d => d.members[0] === uid && d.members.length > 1).map(d => d.name)
  const ok = confirmOk(typed, user.email, user.displayName)
  async function run() {
    if (busy || !ok) return
    setBusy(true); setError('')
    try {
      await deleteAccount({ confirm: typed.trim(), vetDocs })
      forgetLocalPush(uid)
      await signOut('/')
    } catch (e) { setError(friendlyError(e)); setBusy(false); if (vetDocs === 'keep') setKeptBefore(true) }
  }
  const cancel = () => { setStep(0); setTyped(''); setVetDocs('delete'); setError('') }
  return <Card className="delete-account">
    <div className="stack" style={{ gap: 8 }} role="group" aria-label="계정 삭제">
      {step === 0
        ? <><p className="small">내 계정과 기록을 지워요. 누르면 무엇이 지워지는지 먼저 보여 드려요.</p><div className="row"><Button variant="secondary" className="btn-danger-soft" onClick={() => setStep(1)}>계정 삭제(탈퇴)</Button></div></>
        : <>
          <p className="small">탈퇴하면 <b>되돌릴 수 없어요.</b></p>
          <ul className="small stack" style={{ gap: 4, margin: 0, paddingLeft: 20 }}>
            <li>나 혼자 쓰는 강아지는 먹은 기록 · 체중 · 산책 · 예방접종 · 병원 기록과 올린 서류 사진·PDF 까지 모두 지워져요.</li>
            <li>가족과 함께 쓰는 강아지에서는 나만 빠져요. 내가 남긴 기록과 메모는 가족의 기록이라 남고, 누가 남겼는지는 지워져 「탈퇴한 가족」으로 보여요. 예전에 빠진 강아지도 같아요. 내가 켠 자동 기록은 관리자에게 넘어가요.</li>
            <li>내 알림 · 기록 알림 · 성분표 사용 횟수가 지워지고, 로그인 계정도 지워져요.</li>
            <li>내가 등록한 제품은 다른 사람이 쓰고 있으면 남기고 등록한 사람 표시만 지워요. 아무도 안 쓰면 지워요. 보낸 의견은 보낸 사람 표시만 지워요.</li>
          </ul>
          {blocked.length > 0
            ? <>
              <p className="small" role="alert"><b className="break">{blocked.join(', ')}</b>의 관리자는 나예요. 「건강」에서 그 강아지의 「가족」으로 가서 먼저 다른 가족에게 관리자를 넘겨야 탈퇴할 수 있어요.</p>
              <div className="row"><Button variant="secondary" onClick={cancel}>닫기</Button></div>
            </>
            : <>
              <fieldset className="choice-set" disabled={busy}>
                <legend className="small"><b>가족 강아지에 내가 올린 병원 서류</b></legend>
                <label className="check small"><input type="radio" name="vetDocs" checked={vetDocs === 'delete'} onChange={() => setVetDocs('delete')} />지우기 (가족도 더 볼 수 없어요)</label>
                <label className="check small"><input type="radio" name="vetDocs" checked={vetDocs === 'keep'} onChange={() => setVetDocs('keep')} />가족을 위해 남기기</label>
                <p className="muted small">예전에 빠진 강아지의 서류도 들어가요. 서류에 내 이름이나 주소가 적혀 있으면 「지우기」를 골라 주세요. 남기면 탈퇴한 뒤에는 내가 지울 수 없고, 그 강아지의 관리자가 지울 수 있어요.</p>
                {keptBefore && vetDocs === 'delete' && <p className="small" role="status">앞에서 「남기기」로 하다가 멈췄어요. 이미 남긴 서류가 있으면 「지우기」를 골라도 남을 수 있어요. 그런 서류는 그 강아지의 관리자가 지울 수 있어요.</p>}
              </fieldset>
              <p className="small">정말 탈퇴하려면 내 이메일{user.email ? <> <b className="break">{user.email}</b></> : ''}{user.displayName ? <> 또는 이름 <b className="break">{user.displayName}</b></> : ''}을(를) 똑같이 적어 주세요.</p>
              <Field label="이메일 또는 이름 확인"><input value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" /></Field>
              <div className="row">
                <Button variant="secondary" disabled={busy} onClick={cancel}>취소</Button>
                <Button className="btn-danger-soft" disabled={busy || !ok} onClick={() => void run()}>{busy ? '지우는 중…' : '탈퇴하기'}</Button>
              </div>
            </>}
        </>}
      <ErrorText message={error} />
    </div>
  </Card>
}
