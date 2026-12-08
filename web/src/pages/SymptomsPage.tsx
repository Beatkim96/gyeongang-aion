// 증상 정보 (2026-10-27 기능 2차 3) — /symptoms (고르기) · /symptoms/:id (증상 하나). 로그인 없이 열린다 (도움말에서 오는 사람도 있고, 급할 때 막히면 안 돼서).
// 🔴 내용은 shared/symptoms.ts 고정 목록 중 reviewed: true 만. 증상을 입력받아 판단하는 기능 없음, 약 이름·용량 없음.
// 2026-12-04 읽기 편하게 (진기 「눈 아파」 — 한 화면에 9개 증상 · 출처 링크 61개가 다 펼쳐져 폰 11장 분량이었다):
//   - 고르기 화면 → 증상별 화면으로 나눔 (NHS · PetMD · 서울아산병원 방식)
//   - 「병원에 가야 하는 신호」는 주의색 상자로 맨 위 (고르기 화면의 응급 신호는 접힌 블록 — 12/5), 제목은 행동으로 (NHS care card — 색만으로 구분하지 않는다)
//   - 출처는 빼지 않고 「출처 보기」에 접어 둠 (진기 「궁금하면 열어볼 수 있게」). 문장은 한 글자도 안 바꿈
import { EMERGENCY_SIGNS, HOSPITAL_BOOKING_SEARCH, HOSPITAL_SEARCH, reviewedOnly, SYMPTOMS, SYMPTOM_DISCLAIMER } from '@shared'
import type { SymptomInfo, SymptomSource } from '@shared'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import DocPage from '../components/DocPage'
import BookingMemo from '../components/BookingMemo'
import dogHospital from '../assets/3d/dog_hospital.webp'

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const

/** 같은 출처가 여러 줄에 붙어 있어도 한 번만 */
function uniqueSources(lists: readonly (readonly SymptomSource[])[]): SymptomSource[] {
  const seen = new Map<string, SymptomSource>()
  for (const list of lists) for (const src of list) if (!seen.has(src.url)) seen.set(src.url, src)
  return [...seen.values()]
}

/** 접어 둔 출처 — 궁금한 사람만 연다 */
function SourceFold({ sources }: { sources: readonly SymptomSource[] }) {
  return <details className="fold fold-src">
    <summary>출처 보기 <span className="muted">({sources.length}곳)</span></summary>
    <ul>{sources.map(src => <li key={src.url}><a href={src.url} {...ext}>{src.title}</a></li>)}</ul>
  </details>
}

function HospitalButtons() {
  return <div className="row hospital-btns" role="group" aria-label="동물병원 찾기">
    <a className="btn btn-primary" href={HOSPITAL_SEARCH[0].url} {...ext}>{HOSPITAL_SEARCH[0].label}</a>
    <a className="btn btn-secondary" href={HOSPITAL_SEARCH[1].url} {...ext}>{HOSPITAL_SEARCH[1].label}</a>
  </div>
}

function SymptomList({ search }: { search: string }) {
  const signs = reviewedOnly(EMERGENCY_SIGNS)
  const symptoms = reviewedOnly(SYMPTOMS)
  return <DocPage title="증상 정보" pet={dogHospital}>
    <p className="muted small lead">누구에게나 같은 일반 정보예요. 견강하게는 진단하지 않아요.</p>
    {/* 11/16 검수: 지금 제공 범위(출처 확인 중)를 제목 바로 아래에서 먼저 */}
    {symptoms.length === 0 && <p className="symptom-status"><b>증상 정보는 출처 확인 중이에요.</b></p>}
    {/* 12/5 진기 「블럭형 토글로」 — 응급 신호 22줄은 접힌 상자 하나로 맨 위. 누르면 그 자리에서 펼쳐진다 */}
    {signs.length > 0 && <details className="care-box care-fold">
      <summary><h2>바로 동물병원에 가야 하는 신호</h2><span className="fold-count">{signs.length}가지</span></summary>
      <div className="stack fold-body">
        <ul>{signs.map(s => <li key={s.text}>{s.text}</li>)}</ul>
        <SourceFold sources={uniqueSources(signs.map(s => s.sources))} />
      </div>
    </details>}
    {symptoms.length > 0 && <section className="stack" aria-labelledby="h-pick">
      <h2 id="h-pick">증상별로 보기</h2>
      <ul className="sym-grid">{symptoms.map(s => <li key={s.id}><Link className="sym-tile" to={`/symptoms/${s.id}${search}`}>{s.name}</Link></li>)}</ul>
    </section>}
    <HospitalButtons />
    {/* 예약 · 조건 검색은 한 단계 접는다 — 급할 때 먼저 보이는 건 위 두 버튼 */}
    <details className="fold">
      <summary>예약 · 조건으로 찾기</summary>
      <div className="stack fold-body">
        {/* 11/25 예약 연결 — 네이버 검색으로만 넘긴다. 예약은 보호자가 네이버에서 병원과 직접 */}
        <div className="row hospital-btns" role="group" aria-label="동물병원 예약">
          <a className="btn btn-secondary" href={HOSPITAL_BOOKING_SEARCH.url} {...ext}>{HOSPITAL_BOOKING_SEARCH.label}</a>
        </div>
        {/* 11/27 A5-1 — 예약 버튼 바로 아래: 전화 걸기 직전에 보는 자리. 같은 화면에서 펼침(새 화면 X), 저장 안 함 */}
        <BookingMemo />
        {/* 11/26 건강 정보 묶음 — 24시 · 입원 · 진료 분야 조건 검색과 전화 체크리스트는 /health 로 */}
        <p className="small"><Link className="link" to="/health#hospitals">조건으로 동물병원 찾기 · 전화로 확인할 것</Link></p>
      </div>
    </details>
    <p className="muted small">지도는 카카오맵, 예약은 네이버 검색으로 열려요. 예약은 네이버에서 병원과 직접 해요. 특정 병원을 골라 드리지 않아요.</p>
  </DocPage>
}

function SymptomDetail({ symptom, search }: { symptom: SymptomInfo; search: string }) {
  const s = symptom
  return <DocPage title={s.name}>
    <p className="small back-line"><Link className="link" to={`/symptoms${search}`}>‹ 증상 정보</Link></p>
    {s.vetSigns.length > 0 && <section className="care-box stack" aria-labelledby="h-vet">
      <h2 id="h-vet">병원에 가야 하는 신호</h2>
      <ul>{s.vetSigns.map(t => <li key={t}>{t}</li>)}</ul>
    </section>}
    <HospitalButtons />
    {s.watchAtHome.length > 0 && <section className="stack read-sec" aria-labelledby="h-watch"><h2 id="h-watch">집에서 지켜볼 것</h2><ul>{s.watchAtHome.map(t => <li key={t}>{t}</li>)}</ul></section>}
    {s.avoid.length > 0 && <section className="stack read-sec" aria-labelledby="h-avoid"><h2 id="h-avoid">하지 말 것</h2><ul>{s.avoid.map(t => <li key={t}>{t}</li>)}</ul></section>}
    {s.causeExamples.length > 0 && <details className="fold">
      <summary>흔히 알려진 원인의 예시</summary>
      <ul className="fold-body">{s.causeExamples.map(t => <li key={t}>{t}</li>)}</ul>
    </details>}
    <SourceFold sources={s.sources} />
    <p className="small note-line">{SYMPTOM_DISCLAIMER}</p>
  </DocPage>
}

export default function SymptomsPage() {
  const { id } = useParams()
  // 오늘 화면에서 들고 온 강아지(?dog=)를 그대로 — 「오늘로 돌아가기」가 그 강아지로 간다
  const { search } = useLocation()
  if (!id) return <SymptomList search={search} />
  const symptom = reviewedOnly(SYMPTOMS).find(s => s.id === id)
  if (!symptom) return <Navigate to={`/symptoms${search}`} replace />
  return <SymptomDetail symptom={symptom} search={search} />
}
