// 가족 관리 (2026-11-26 점검 B1 · 진기 결정) — 그 강아지의 「가족」 화면(/dogs/:id/family, 2026-12-08 「내 정보」에서 옮김), 초대 코드 카드 아래.
// 드물게 쓰는 단추라 작게 둔다 (quiet-row-btn) — 예전엔 화면 폭을 다 차지했다.
// 관리자(members[0] = 처음 등록한 사람)만: 초대 코드 바꾸기 · 관리자 넘기기 · 가족 내보내기. 셋 다 서버 함수가 한다 —
// 규칙은 화면에서 members·inviteCode 를 못 바꾸게 막고, 내보낸 사람의 users.dogs 는 남의 문서라 서버만 고칠 수 있다.
// 내보내면 코드도 같이 바뀐다 (같은 코드로 바로 다시 못 들어오게). 그 사람이 남긴 기록은 지우지 않는다.
// 관리자는 가족이 있으면 넘기기 전엔 「내 목록에서 빼기」를 못 한다 (규칙). 자동으로 다음 사람이 이어받지 않는다.
import { copula } from '../lib/josa'
import { useEffect, useState } from 'react'
import { callable } from '../firebase'
import { friendlyError } from '../lib/errors'
import { createUserNameLookup } from '../lib/userNames'
import { Button, ErrorText } from './ui'

const resetInviteCode = callable<{ dogId: string }, { inviteCode: string }>('resetInviteCode')
const removeFamily = callable<{ dogId: string; uid: string }, { inviteCode: string }>('removeFamily')
const transferManager = callable<{ dogId: string; uid: string }, { ok: boolean }>('transferManager')

type Props = { dogId: string; dogName: string; members: string[]; me: string; hasCode: boolean; onCode: (code: string) => void; onChanged: () => void }
type Confirm = { kind: 'code' } | { kind: 'remove' | 'transfer'; uid: string } | null

export default function FamilyManage({ dogId, dogName, members, me, hasCode, onCode, onChanged }: Props) {
  const [removed, setRemoved] = useState<string[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const manager = members[0] === me
  const family = members.filter(uid => uid !== me && !removed.includes(uid))
  const familyKey = family.join(',')
  const managerUid = members[0]
  useEffect(() => {
    const uids = manager ? familyKey : managerUid && managerUid !== me ? managerUid : ''
    if (!uids) return
    let active = true
    const lookup = createUserNameLookup()
    void Promise.all(uids.split(',').map(async uid => [uid, await lookup(uid).catch(() => '가족')] as const))
      .then(pairs => { if (active) setNames(n => ({ ...n, ...Object.fromEntries(pairs) })) })
    return () => { active = false }
  }, [manager, familyKey, managerUid, me])
  if (!manager) {
    return members.length >= 2 ? <div className="stack" style={{ gap: 4 }}>
      <p className="muted small">관리자는 <b className="break">{names[managerUid] ?? '처음 등록한 가족'}</b>{copula(names[managerUid] ?? '처음 등록한 가족')}. 초대 코드 바꾸기 · 가족 내보내기는 관리자가 할 수 있어요.</p>
      <p className="muted small" role="status">{notice}</p>
    </div> : null
  }
  async function run(task: () => Promise<void>, done: string) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try { await task(); setNotice(done); setConfirm(null) } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  const resetCode = () => run(async () => { onCode((await resetInviteCode({ dogId })).data.inviteCode) }, '새 초대 코드로 바꿨어요. 예전 코드로는 이제 합류할 수 없어요.')
  const remove = (uid: string) => run(async () => {
    const { data } = await removeFamily({ dogId, uid })
    setRemoved(list => [...list, uid])
    onCode(data.inviteCode)
    onChanged()
  }, '가족에서 내보냈어요. 초대 코드도 새로 바뀌었어요.')
  const transfer = (uid: string) => run(async () => { await transferManager({ dogId, uid }); onChanged() },
    `${names[uid] ?? '가족'}님이 이제 관리자예요. 나는 「내 목록에서 빼기」로 나갈 수 있어요.`)
  return <div className="stack family-manage" role="group" aria-label={`${dogName} 가족 관리`} style={{ gap: 8 }}>
    <p className="muted small">{dogName}의 관리자는 나예요.</p>
    {/* 코드가 아직 없으면 「바꾸기」는 안 보인다 — 위 코드 상자의 「초대 코드 만들기」가 그 일을 한다 (2026-12-06) */}
    {confirm?.kind === 'code'
      ? <div className="stack" style={{ gap: 6 }}>
        <p className="small">초대 코드를 새로 바꿀까요? 이미 함께하는 가족은 그대로이고, 예전 코드로는 더 합류할 수 없어요.</p>
        <div className="row"><Button variant="secondary" disabled={busy} onClick={() => setConfirm(null)}>취소</Button><Button disabled={busy} onClick={() => void resetCode()}>{busy ? '바꾸는 중…' : '새 코드로 바꾸기'}</Button></div>
      </div>
      : hasCode && <div className="row"><Button variant="secondary" className="quiet-row-btn" disabled={busy} onClick={() => setConfirm({ kind: 'code' })}>초대 코드 바꾸기</Button></div>}
    {family.length > 0 && <>
      <h3 className="me-sub">함께하는 가족</h3>
      <ul className="stack" style={{ gap: 6, listStyle: 'none', padding: 0, margin: 0 }} aria-label={`${dogName} 가족 목록`}>{family.map(uid => {
        const name = names[uid] ?? '가족'
        const open = confirm && confirm.kind !== 'code' && confirm.uid === uid ? confirm.kind : null
        return <li key={uid} className="stack" style={{ gap: 6 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}><span className="break">{name}</span>
            {!open && <span className="row">
              <Button variant="secondary" className="quiet-row-btn" disabled={busy} aria-label={`${name}에게 관리자 넘기기`} onClick={() => setConfirm({ kind: 'transfer', uid })}>관리자 넘기기</Button>
              <Button variant="secondary" className="quiet-row-btn" disabled={busy} aria-label={`${name} 내보내기`} onClick={() => setConfirm({ kind: 'remove', uid })}>내보내기</Button>
            </span>}</div>
          {open === 'transfer' && <div className="stack" style={{ gap: 6 }}>
            <p className="small"><b>{name}</b>님에게 {dogName}의 관리자를 넘길까요? 나는 가족으로 남고, 초대 코드 바꾸기 · 내보내기는 {name}님이 하게 돼요.</p>
            <div className="row"><Button variant="secondary" disabled={busy} onClick={() => setConfirm(null)}>취소</Button><Button disabled={busy} onClick={() => void transfer(uid)}>{busy ? '넘기는 중…' : '관리자 넘기기 확인'}</Button></div>
          </div>}
          {open === 'remove' && <div className="stack" style={{ gap: 6 }}>
            <p className="small"><b>{name}</b>님을 {dogName}의 가족에서 내보낼까요? 더는 기록을 보거나 남길 수 없고, 초대 코드도 새로 바뀌어요. 지금까지 남긴 기록은 그대로 남아요.</p>
            <div className="row"><Button variant="secondary" disabled={busy} onClick={() => setConfirm(null)}>취소</Button><Button className="btn-danger-soft" disabled={busy} onClick={() => void remove(uid)}>{busy ? '내보내는 중…' : '내보내기 확인'}</Button></div>
          </div>}
        </li>
      })}</ul>
    </>}
    <p className="muted small" role="status">{notice}</p>
    <ErrorText message={error} />
  </div>
}
