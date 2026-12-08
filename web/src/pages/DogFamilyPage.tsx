// 「가족」 /dogs/:dogId/family (2026-12-08) — 건강 화면의 그 강아지 칸에서 온다. 예전엔 「내 정보」에 강아지 수만큼 반복해서 있었다.
// 이 강아지의 초대 코드(보기 · 복사 · 처음 만들기) + 가족 관리(FamilyManage: 코드 바꾸기 · 관리자 넘기기 · 내보내기 — 서버 함수가 한다).
// 받은 코드로 합류하는 칸은 「강아지 등록」 화면(JoinDogForm)으로 갔다.
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { callable } from '../firebase'
import { useAuth } from '../lib/auth'
import { useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import AppLayout from '../components/AppLayout'
import FamilyManage from '../components/FamilyManage'
import { Button, Card, ErrorText, LinkButton, Loading } from '../components/ui'
import dogEnvelope from '../assets/3d/dog_envelope.webp'

export default function DogFamilyPage() {
  const { dogId } = useParams()
  const { user } = useAuth()
  const { dogs, loading, stalled, offline, offlineBanner, error: dogsError, reload } = useDogs()
  const dog = dogs.find(item => item.id === dogId)
  // 코드 바꾸기·내보내기 뒤 새 코드 — useDogs 는 users 문서가 바뀔 때만 개 문서를 다시 읽어서 여기 들고 있는다 (2026-11-26 B1)
  const [fresh, setFresh] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  if (loading) return <AppLayout title="가족"><Loading slow={stalled} /></AppLayout>
  if (dogsError) return <AppLayout title="가족"><ErrorText message={dogsError} /></AppLayout>
  if (!dog && offline) return <AppLayout title="가족" offline><Card><p className="muted">이 기기에 저장된 강아지 정보가 아직 없어요. 연결되면 바로 불러와요.</p></Card></AppLayout>
  if (!dog || !user) return <AppLayout title="가족">
    <Card><h2>강아지를 찾을 수 없어요</h2><p><Link className="link" to="/dogs">건강으로 가기</Link></p></Card>
  </AppLayout>
  const code = fresh ?? dog.inviteCode
  const manager = dog.members[0] === user.uid
  // 초대 코드 처음 만들기 (2026-11-29 L3) — 개를 만들 땐 코드가 없다. 관리자가 누르면 서버(resetInviteCode)가 겹치지 않게 뽑는다
  async function makeCode() {
    if (busy || !dog) return
    setBusy(true); setError(''); setNotice('')
    try {
      const resetInviteCode = callable<{ dogId: string }, { inviteCode: string }>('resetInviteCode')
      const { data } = await resetInviteCode({ dogId: dog.id })
      setFresh(data.inviteCode)
      setNotice('초대 코드를 만들었어요. 가족에게 보내 주세요.')
    } catch (e) { setError(friendlyError(e)) } finally { setBusy(false) }
  }
  async function copy(value: string) {
    setError(''); setNotice('')
    try { await navigator.clipboard.writeText(value); setNotice('초대 코드를 복사했어요.') } catch (e) { setError(friendlyError(e)) }
  }
  return <AppLayout title={`${dog.name} 가족`} offline={offlineBanner}>
    <div className="stack me-page">
    <p className="muted small lead">초대 코드를 받은 가족은 {dog.name}의 기록을 같이 보고 같이 남겨요.</p>
    <Card>
      <div className="card-head"><h2>초대 코드</h2><img className="card-pet" src={dogEnvelope} alt="" width="692" height="880" /></div>
      {/* 가족에게 불러줄 코드라 크게, 한 글자씩 읽히게. 코드가 아직 없으면 관리자에게 「만들기」 */}
      {code
        ? <div className="code-box"><span><span className="muted small break">{dog.name} 초대 코드</span><br /><b className="num">{code}</b></span><Button variant="secondary" aria-label={`${dog.name} 초대 코드 복사`} onClick={() => copy(code)}>초대 코드 복사</Button></div>
        : <div className="code-box"><span><span className="muted small break">{dog.name} 초대 코드</span><br /><span className="small">{manager ? '아직 없어요. 가족을 초대할 때 만들어 주세요.' : '아직 없어요. 관리자가 만들 수 있어요.'}</span></span>{manager && <Button variant="secondary" aria-label={`${dog.name} 초대 코드 만들기`} disabled={busy} onClick={() => void makeCode()}>초대 코드 만들기</Button>}</div>}
      <p className="muted small">받은 가족은 「건강」 아래 「강아지 등록」 화면의 「초대 코드 넣기」에 이 코드를 넣으면 돼요.</p>
      <p className="muted small" role="status">{notice}</p>
      <ErrorText message={error} />
    </Card>
    <Card>
      <FamilyManage dogId={dog.id} dogName={dog.name} members={dog.members} me={user.uid} hasCode={!!code} onCode={setFresh} onChanged={reload} />
      {dog.members.length < 2 && <p className="muted small">아직 함께하는 가족이 없어요.</p>}
    </Card>
    <LinkButton variant="secondary" to={`/dogs?dog=${dog.id}`}>건강으로</LinkButton>
    </div>
  </AppLayout>
}
