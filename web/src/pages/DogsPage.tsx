import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { httpsCallable } from 'firebase/functions'
import { ageMonths, dailyKcalDetail } from '@shared/nutrition'
import { findBreed, isExampleBreed } from '@shared/breeds'
import { functions } from '../firebase'
import { useDogs } from '../lib/dogs'
import { friendlyError } from '../lib/errors'
import AppLayout from '../components/AppLayout'
import InstallHint from '../components/InstallHint'
import PushToggle from '../components/PushToggle'
import { Button, Card, EmptyState, ErrorText, Field, LinkButton, Loading } from '../components/ui'
import dogEnvelope from '../assets/3d/dog_envelope.webp'

function age(birthYm: string) {
  const m = ageMonths(birthYm)
  if (!Number.isFinite(m)) return '모름'
  return m < 12 ? `${m}개월` : `${Math.floor(m / 12)}살${m % 12 ? ` ${m % 12}개월` : ''}`
}

/** 접힘 「견종 정보」 — 크기 · 성체 체중 범위 · 출처만 (2026-10-30 기능 4차 C). 🔴 질병·체질 같은 판정은 싣지 않는다 */
function BreedInfo({ breed }: { breed?: string }) {
  const b = findBreed(breed)
  if (!b) return null
  return <details className="basis small" aria-label="견종 정보">
    <summary>견종 정보</summary>
    <p><b>{b.nameKo}</b> ({b.nameEn}){isExampleBreed(b) && ' · 예시 데이터 (출처 확인 중)'}</p>
    {(b.sizeGroup || b.adultKgMin != null) && <p className="num">{b.sizeGroup && `크기: ${b.sizeGroup}`}{b.sizeGroup && b.adultKgMin != null && ' · '}{b.adultKgMin != null && `다 컸을 때 체중 ${b.adultKgMin}~${b.adultKgMax} kg (보통 ${b.adultKgTypical} kg)`}{b.weightSource && ` · 체중 출처 ${b.weightSource}`}</p>}
    {b.lifespanYears != null && <p className="num">수명: 약 {b.lifespanYears}년</p>}
    {b.origin && <p>원산지: {b.origin}</p>}
    {b.notes.map(n => <p key={n.text}>{n.text}{n.source && <span className="muted"> ({n.source})</span>}</p>)}
    <p className="muted">출처: {b.sources.map((src, i) => <span key={src.url}>{i > 0 && ' · '}<a className="link" href={src.url} target="_blank" rel="noopener noreferrer">{src.title}</a></span>)}</p>
    <p className="muted">같은 견종이라도 개마다 체중이 달라요. 범위는 참고용이에요.</p>
  </details>
}

export default function DogsPage() {
  const { dogs, loading, error } = useDogs()
  const [inviteCode, setInviteCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const navigate = useNavigate()
  async function join(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!/^[A-Z0-9]{6}$/.test(inviteCode)) { setActionError('대문자·숫자 6자리 코드를 입력해 주세요.'); return }
    setBusy(true); setActionError('')
    try {
      const joinDog = httpsCallable<{ inviteCode: string }, { dogId: string; name: string }>(functions, 'joinDog')
      const { data } = await joinDog({ inviteCode })
      navigate(`/today?dog=${encodeURIComponent(data.dogId)}`)
    } catch (e) { setActionError((e as { code?: string })?.code === 'functions/not-found' ? '그 코드의 강아지가 없어요' : friendlyError(e)) } finally { setBusy(false) }
  }
  async function copy(code: string) {
    setActionError(''); setNotice('')
    try { await navigator.clipboard.writeText(code); setNotice('초대 코드를 복사했어요.') } catch (e) { setActionError(friendlyError(e)) }
  }
  return <AppLayout title="우리 강아지">
    <ErrorText message={error || actionError} />
    <p className="muted small" role="status">{notice}</p>
    <div className="cols">
    <div className="stack">
    {loading ? <Loading /> : dogs.length === 0
      ? <Card><EmptyState title="등록된 강아지가 없어요.">등록하거나, 가족에게 받은 초대 코드로 합류해 주세요.</EmptyState></Card>
      : dogs.map(dog => <Card key={dog.id}>
          <div className="dog-head"><span className="avatar" aria-hidden="true">{dog.name.slice(0, 1)}</span><h2 className="break">{dog.name}</h2>{dog.sex && <span className="muted small" aria-label="성별">{dog.sex === 'male' ? '수컷' : '암컷'}</span>}</div>
          <div className="stats num">
            <div><b>{dog.weightKg} kg</b><span>체중</span></div>
            <div><b>{age(dog.birthYm)}</b><span>나이</span></div>
            <div><b>{dailyKcalDetail(dog).kcal} kcal</b><span>하루 권장</span></div>
          </div>
          {/* 가족에게 불러줄 코드라 크게, 한 글자씩 읽히게 */}
          <div className="code-box"><span><span className="muted small">초대 코드</span><br /><b className="num">{dog.inviteCode}</b></span><Button variant="secondary" onClick={() => copy(dog.inviteCode)}>초대 코드 복사</Button></div>
          <LinkButton block to={`/today?dog=${encodeURIComponent(dog.id)}`}>오늘 보기</LinkButton>
          <LinkButton block variant="secondary" to={`/dogs/${encodeURIComponent(dog.id)}/edit`}>정보 고치기</LinkButton>
          <LinkButton block variant="secondary" to={`/dogs/${encodeURIComponent(dog.id)}/weight`}>체중 기록</LinkButton>
          <BreedInfo breed={dog.breed} />
        </Card>)}
    <LinkButton variant="secondary" block to="/dogs/new">강아지 등록</LinkButton>
    </div>
    <Card tone="blush">
      <img className="art" src={dogEnvelope} alt="" width="384" height="440" style={{ width: 130, justifySelf: 'center' }} />
      <h2>초대 코드로 합류</h2>
      <p className="muted small">가족이 보내준 6자리 코드를 넣으면 같은 강아지를 같이 기록해요.</p>
      <form className="stack" onSubmit={join}>
        <Field label="초대 코드"><input value={inviteCode} onChange={e => setInviteCode(e.target.value.toUpperCase())} required minLength={6} maxLength={6} pattern="[A-Z0-9]{6}" autoCapitalize="characters" /></Field>
        <Button type="submit" block disabled={busy}>{busy ? '합류 중…' : '가족으로 합류'}</Button>
      </form>
    </Card>
    </div>
    {!loading && dogs.length > 0 && <PushToggle family={dogs.some(d => d.members.length >= 2)} />}
    <InstallHint />
  </AppLayout>
}
