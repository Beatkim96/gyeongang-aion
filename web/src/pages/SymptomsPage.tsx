// 증상 정보 (2026-10-27 기능 2차 3) — /symptoms. 로그인 없이 열린다 (도움말에서 오는 사람도 있고, 급할 때 막히면 안 돼서).
// 🔴 내용은 shared/symptoms.ts 고정 목록 중 reviewed: true 만. 증상을 입력받아 판단하는 기능 없음, 약 이름·용량 없음.
import { EMERGENCY_SIGNS, HOSPITAL_SEARCH, reviewedOnly, SYMPTOMS, SYMPTOM_DISCLAIMER } from '@shared'
import type { SymptomSource } from '@shared'
import DocPage from '../components/DocPage'

function Sources({ list }: { list: readonly SymptomSource[] }) {
  return <>{list.map((src, i) => <span key={src.url}>{i > 0 && '; '}<a href={src.url} target="_blank" rel="noopener noreferrer">{src.title}</a></span>)}</>
}

export default function SymptomsPage() {
  const signs = reviewedOnly(EMERGENCY_SIGNS)
  const symptoms = reviewedOnly(SYMPTOMS)
  return <DocPage title="증상 정보" updated="2026-10-27">
    {signs.length > 0 && <section className="symptom-urgent stack" style={{ gap: 8 }} aria-label="바로 동물병원에 가야 하는 신호">
      <h2>바로 동물병원에 가야 하는 신호</h2>
      <ul>{signs.map(s => <li key={s.text}>{s.text} <span className="muted small">— <Sources list={s.sources} /></span></li>)}</ul>
    </section>}
    <div className="row" aria-label="동물병원 찾기">
      {HOSPITAL_SEARCH.map(h => <a key={h.url} className="btn btn-secondary" href={h.url} target="_blank" rel="noopener noreferrer">{h.label}</a>)}
    </div>
    <p className="muted small">카카오맵 검색으로 열려요. 특정 병원을 골라 드리지 않아요.</p>
    {symptoms.length === 0
      ? <p><b>증상 정보는 출처 확인 중이에요.</b></p>
      : symptoms.map(s => <section key={s.id} className="symptom-card stack" style={{ gap: 8 }}>
          <h2>{s.name}</h2>
          {s.causeExamples.length > 0 && <><h3>흔히 알려진 원인의 예시</h3><ul>{s.causeExamples.map(t => <li key={t}>{t}</li>)}</ul></>}
          {s.watchAtHome.length > 0 && <><h3>집에서 지켜볼 것</h3><ul>{s.watchAtHome.map(t => <li key={t}>{t}</li>)}</ul></>}
          {s.vetSigns.length > 0 && <><h3>병원에 가야 하는 신호</h3><ul>{s.vetSigns.map(t => <li key={t}>{t}</li>)}</ul></>}
          {s.avoid.length > 0 && <><h3>하지 말 것</h3><ul>{s.avoid.map(t => <li key={t}>{t}</li>)}</ul></>}
          <p className="muted small">출처: <Sources list={s.sources} /></p>
          <p className="small"><b>{SYMPTOM_DISCLAIMER}</b></p>
        </section>)}
  </DocPage>
}
