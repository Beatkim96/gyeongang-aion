// 「건강」 /dogs (2026-12-05 — 예전 이름 「강아지 정보」, 11/04 개편) — 메뉴의 세 번째 칸. 홈 강아지 카드의 › 로도 온다.
// 드물게 하는 일을 한곳에: 강아지별 체중 · 예방접종 · 병원 기록 · 정보 고치기 + 읽을거리(증상 정보 · 건강 정보 · 동물병원 찾기)
// 강아지별 카드: 체중 · 나이 · 하루 권장 · 체중 기록 · 예방접종 · 병원 기록(11/25) · 정보 고치기 · 가족 · 알림(12/8 — 「내 정보」에 강아지 수만큼 반복되던 초대 코드·기록 알림을 강아지 쪽으로) · 견종 정보.
import { ageMonths, dailyKcalDetail } from '@shared/nutrition'
import { guideStageForMonths } from '@shared/healthInfo'
import { useDailyBase } from '../lib/vetPlan'
import { findBreed, isExampleBreed } from '@shared/breeds'
import { Link, useSearchParams } from 'react-router-dom'
import { useDogs } from '../lib/dogs'
import AppLayout from '../components/AppLayout'
import { Button, Card, EmptyState, ErrorText, LinkButton, Loading } from '../components/ui'
import dogScale from '../assets/3d/dog_scale.webp'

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

const stroke = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const CARE_ICON = {
  weight: <svg {...stroke}><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M9 9a3 3 0 0 1 6 0M12 9l1.5-1.5" /></svg>,
  vaccine: <svg {...stroke}><path d="m14 4 6 6M17 7l-8.5 8.5L6 18l-2 2M8.5 15.5 6 13l7-7M12 11l1.5 1.5" /></svg>,
  docs: <svg {...stroke}><path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5" /></svg>,
  edit: <svg {...stroke}><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" /></svg>,
  symptom: <svg {...stroke}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>,
  book: <svg {...stroke}><path d="M5 4h9a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4zM9 9h5M9 13h5" /></svg>,
  family: <svg {...stroke}><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M16 5.2a3 3 0 0 1 0 5.6M17.5 14.3A6 6 0 0 1 21 20" /></svg>,
  bell: <svg {...stroke}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" /></svg>,
  pin: <svg {...stroke}><path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11zM12 8v4M10 10h4" /></svg>,
}

function healthLink(dog: { id: string; birthYm: string }) {
  const stage = guideStageForMonths(ageMonths(dog.birthYm))
  return `/health?${new URLSearchParams({ dog: dog.id })}#${stage ? `stage-${stage}` : 'stages'}`
}

export default function DogsPage() {
  const { dogs, loading, stalled, offline, offlineBanner, error } = useDogs()
  // 끊긴 채 저장된 강아지도 없으면 「없어요」가 아니라 「아직 못 불러왔어요」 — 등록 단추도 감춘다 (2026-11-29 B1)
  const unknown = offline && dogs.length === 0
  // 메뉴에서 들고 온 강아지(?dog=)를 맨 위에, 읽을거리 링크에도 그대로 실어 보낸다
  // 12/5 진기 「한 번에 세 마리가 다 나오면 너무 아래로 길어진다」 → 한 번에 한 마리. 여러 마리면 위에서 고른다 (오늘 화면의 강아지 선택과 같은 모양)
  const [params, setParams] = useSearchParams()
  const current = dogs.find(d => d.id === params.get('dog')) ?? dogs[0]
  const shown = current ? [current] : []
  // 목록을 아직 불러오는 중이어도 주소의 강아지(?dog=)는 그대로 실어 보낸다 — 빠지면 돌아갈 때 다른 강아지로 간다
  const dogParam = current?.id ?? params.get('dog')
  const q = dogParam ? `?${new URLSearchParams({ dog: dogParam })}` : ''
  return <AppLayout title="건강" offline={offlineBanner || unknown}>
    <ErrorText message={error} />
    <div className="stack dogs-list">
    {dogs.length > 1 && <div className="row dog-pick care-pick" role="group" aria-label="강아지 선택">{dogs.map(item => <Button key={item.id} variant={item.id === current?.id ? 'primary' : 'secondary'} aria-pressed={item.id === current?.id} onClick={() => setParams({ dog: item.id }, { replace: true })}>{item.name}</Button>)}</div>}
    {loading ? <Loading slow={stalled} /> : unknown
      ? <Card><p className="muted">이 기기에 저장된 강아지 정보가 아직 없어요. 연결되면 바로 불러와요.</p></Card>
      : dogs.length === 0
      ? <Card><EmptyState title="등록된 강아지가 없어요.">등록하거나, 가족에게 받은 초대 코드로 합류해 주세요.</EmptyState></Card>
      : shown.map(dog => <Card key={dog.id}>
          <div className="dog-head"><span className="avatar" aria-hidden="true">{dog.name.slice(0, 1)}</span><h2 className="break">{dog.name}</h2>{dog.sample && <span className="sample-badge">테스트용</span>}<img className="card-pet card-pet-right" src={dogScale} alt="" width="596" height="880" />{dog.sex && <span className="muted small" aria-label="성별">{dog.sex === 'male' ? '수컷' : '암컷'}</span>}</div>
          <div className="stats num">
            <div><b>{dog.weightKg} kg</b><span>체중</span></div>
            <div><b>{age(dog.birthYm)}</b><span>나이</span></div>
            <DailyBaseStat dog={dog} />
          </div>
          {/* 12/5: 큰 칸 — 자주 쓰는 순서 (체중 → 예방접종 → 병원 기록 → 정보 고치기) · 12/8: 가족 · 알림 (거의 안 쓰는 것이라 맨 뒤) */}
          <nav className="care-grid" aria-label={`${dog.name} 건강 기록`}>
            <Link className="care-tile" to={`/dogs/${encodeURIComponent(dog.id)}/weight`}><i aria-hidden="true">{CARE_ICON.weight}</i>체중 기록</Link>
            <Link className="care-tile" to={`/dogs/${encodeURIComponent(dog.id)}/vaccines`}><i aria-hidden="true">{CARE_ICON.vaccine}</i>예방접종</Link>
            <Link className="care-tile" to={`/dogs/${encodeURIComponent(dog.id)}/vet-docs`}><i aria-hidden="true">{CARE_ICON.docs}</i>병원 기록</Link>
            <Link className="care-tile" to={`/dogs/${encodeURIComponent(dog.id)}/edit`}><i aria-hidden="true">{CARE_ICON.edit}</i>정보 고치기</Link>
            <Link className="care-tile" to={`/dogs/${encodeURIComponent(dog.id)}/family`}><i aria-hidden="true">{CARE_ICON.family}</i>가족</Link>
            <Link className="care-tile" to={`/dogs/${encodeURIComponent(dog.id)}/alerts`}><i aria-hidden="true">{CARE_ICON.bell}</i>알림</Link>
          </nav>
          <BreedInfo breed={dog.breed} />
          {/* 11/26 건강 정보 묶음 (A3) — 이 개의 월령 칸으로 바로. 칸을 고를 뿐, 내용은 누구에게나 같다 */}
          <p className="row small"><Link className="link" to={`/today?dog=${encodeURIComponent(dog.id)}`}>오늘 보기</Link><Link className="link" to={healthLink(dog)}>시기별 건강 정보</Link></p>
        </Card>)}
    {/* 읽을거리 — 누구에게나 같은 일반 정보 (판단 없음). 예전엔 홈 바로가기 · 강아지 카드 아래 작은 링크였다 */}
    {!unknown && <Card>
      <h2 className="card-title">알아 두기</h2>
      <nav className="care-grid care-grid-3" aria-label="건강 읽을거리">
        <Link className="care-tile" to={`/symptoms${q}`}><i aria-hidden="true">{CARE_ICON.symptom}</i>증상 정보</Link>
        <Link className="care-tile" to={`/health${q}`}><i aria-hidden="true">{CARE_ICON.book}</i>건강 정보</Link>
        <Link className="care-tile" to={`/health${q}#hospitals`}><i aria-hidden="true">{CARE_ICON.pin}</i>동물병원 찾기</Link>
      </nav>
      <p className="muted small">견강하게는 진단하지 않아요. 진단과 치료는 수의사에게 받으세요.</p>
    </Card>}
    {!unknown && <LinkButton variant="secondary" block to="/dogs/new">강아지 등록</LinkButton>}
    <p className="muted small">가족에게 초대 코드를 받았다면 「강아지 등록」에서 합류할 수 있어요.</p>
    </div>
  </AppLayout>
}

// 강아지 카드의 하루 기준 칸 — 병원 양이 있으면 그 양의 열량 (2026-11-16 인터뷰 근거 기능 1). 카드마다 훅을 쓰려고 따로 뺐다
function DailyBaseStat({ dog }: { dog: Parameters<typeof useDailyBase>[0] & object }) {
  const base = useDailyBase(dog)
  const byVet = base?.source === 'vet'
  return <div><b>{base?.kcal ?? dailyKcalDetail(dog).kcal} kcal</b><span>{byVet ? '하루 병원 양' : '하루 권장'}</span></div>
}
