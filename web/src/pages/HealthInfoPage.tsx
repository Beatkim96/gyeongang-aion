// 건강 정보 (2026-11-26 A8 — 11/24 멘토 「강아지를 건강하게」) — /health. 로그인 없이 열린다 (증상 정보와 같은 틀).
// 세 칸: 시기별 안내(A3) · 영양제 성분(A1) · 동물병원 찾기(A2). 설계 docs/superpowers/specs/2026-11-26-health-info-design.md
// 🔴 내용은 shared/healthInfo.ts 고정 목록 중 reviewed: true 만. 0개면 「출처 확인 중」. 개에 대한 판정 · 제품 연결 · 용량 없음.
// 2026-12-04 읽기 편하게 (진기 「눈 아파」 — 폰 7장, 줄마다 출처 링크): 세 칸을 한 번에 하나씩(#stages · #supplements · #hospitals),
//   시기 · 성분은 접힌 블록(내 강아지 시기 #stage-… 로 오면 그 블록만 펼침), 출처는 블록마다 「출처 보기」에 접어 둠. 문장은 그대로
// 들어오는 길: 강아지 정보 카드 「시기별 건강 정보」(#stage-…) · 예방접종 화면 아래 · 증상 정보 병원 버튼 아래(#hospitals) · 도움말
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  GUIDE_STAGES, HOSPITAL_BOOKING_SEARCH, HOSPITAL_CONDITION_SEARCH, HOSPITAL_FIELD_SEARCH, HOSPITAL_PHONE_CHECKS, HOSPITAL_SEARCH_NOTE,
  reviewedOnly, STAGE_DISCLAIMER, SUPPLEMENT_DISCLAIMER, SUPPLEMENT_NOTES, SUPPLEMENTS,
} from '@shared'
import type { HealthSource, SourcedLine } from '@shared'
import DocPage from '../components/DocPage'
import BookingMemo from '../components/BookingMemo'
import dogNotebook from '../assets/3d/dog_notebook.webp'

const ext = { target: '_blank', rel: 'noopener noreferrer' } as const

/** 같은 출처가 여러 줄에 붙어 있어도 한 번만 */
function uniqueSources(lines: readonly SourcedLine[]): HealthSource[] {
  const seen = new Map<string, HealthSource>()
  for (const l of lines) for (const src of l.sources) if (!seen.has(src.url)) seen.set(src.url, src)
  return [...seen.values()]
}

/** 문장 목록 + 접어 둔 출처 */
function Lines({ lines }: { lines: readonly SourcedLine[] }) {
  const sources = uniqueSources(lines)
  return <>
    <ul>{lines.map(l => <li key={l.text}>{l.text}</li>)}</ul>
    <details className="fold fold-src">
      <summary>출처 보기 <span className="muted">({sources.length}곳)</span></summary>
      <ul>{sources.map(src => <li key={src.url}><a href={src.url} {...ext}>{src.title}</a></li>)}</ul>
    </details>
  </>
}

const TABS = [['stages', '시기별 안내'], ['supplements', '영양제 성분'], ['hospitals', '동물병원 찾기']] as const
type TabId = typeof TABS[number][0]

export default function HealthInfoPage() {
  const stages = reviewedOnly(GUIDE_STAGES)
  const supplements = reviewedOnly(SUPPLEMENTS)
  const notes = reviewedOnly(SUPPLEMENT_NOTES)
  const { hash, search } = useLocation()
  const target = decodeURIComponent(hash.slice(1))
  // 한 번에 한 칸만 — 주소의 # 가 고른다. #stage-… 는 「시기별 안내」 안의 블록
  const tab: TabId = target === 'supplements' || target === 'hospitals' ? target : 'stages'
  // 화면 조각을 늦게 받아서 브라우저의 # 이동이 안 먹는다 → 그린 뒤 직접 옮긴다.
  // 시기 블록(#stage-…)이 아직 검수 전이라 없으면 그 블록을 담은 「시기별 안내」로
  useEffect(() => {
    if (!target) return
    const el = document.getElementById(target) ?? (target.startsWith('stage-') ? document.getElementById('stages') : null)
    el?.scrollIntoView()
  }, [target])

  return <DocPage title="건강 정보" pet={dogNotebook}>
    <p className="muted small lead">누구에게나 같은 일반 정보예요. 견강하게는 진단하지 않아요 — 진단과 치료는 수의사에게 받으세요.</p>
    <nav className="row health-toc" aria-label="건강 정보 바로가기">
      {TABS.map(([id, label]) => <Link key={id} className="health-chip" to={{ pathname: '/health', search, hash: `#${id}` }} aria-current={tab === id ? 'page' : undefined}>{label}</Link>)}
    </nav>

    {tab === 'stages' && <section id="stages" className="health-sec stack" aria-labelledby="h-stages">
      <h2 id="h-stages">시기별 안내</h2>
      {stages.length === 0
        ? <p className="symptom-status"><b>시기별 안내는 출처 확인 중이에요.</b></p>
        : stages.map(s => <details key={s.id} id={`stage-${s.id}`} className="fold-card" open={target === `stage-${s.id}`}>
          <summary><span className="fold-card-title"><h3>{s.title}</h3><span className="muted small">{s.when}</span></span></summary>
          <div className="stack fold-body"><Lines lines={s.lines} /></div>
        </details>)}
      <p className="small note-line">{STAGE_DISCLAIMER}</p>
      <p className="muted small">예방접종 일정은 메뉴 「건강」의 「예방접종」에 따로 있어요.</p>
    </section>}

    {tab === 'supplements' && <section id="supplements" className="health-sec stack" aria-labelledby="h-supplements">
      <h2 id="h-supplements">영양제 성분</h2>
      {supplements.length === 0
        ? <p className="symptom-status"><b>영양제 성분 정보는 출처 확인 중이에요.</b></p>
        : supplements.map(s => <details key={s.id} className="fold-card">
          <summary><span className="fold-card-title"><h3>{s.name}</h3>{s.aka.length > 0 && <span className="muted small">다른 이름: {s.aka.join(' · ')}</span>}</span></summary>
          <div className="stack fold-body"><Lines lines={s.lines} /></div>
        </details>)}
      {notes.length > 0 && <details className="fold-card">
        <summary><span className="fold-card-title"><h3>함께 알아 둘 것</h3></span></summary>
        <div className="stack fold-body"><Lines lines={notes} /></div>
      </details>}
      <p className="small note-line">{SUPPLEMENT_DISCLAIMER}</p>
    </section>}

    {tab === 'hospitals' && <section id="hospitals" className="health-sec stack" aria-labelledby="h-hospitals">
      <h2 id="h-hospitals">동물병원 찾기</h2>
      <h3>조건으로 찾기</h3>
      <div className="row hospital-btns" role="group" aria-label="조건으로 동물병원 찾기">
        {HOSPITAL_CONDITION_SEARCH.map(h => <a key={h.url} className="btn btn-secondary" href={h.url} {...ext}>{h.label}</a>)}
      </div>
      <h3>진료 분야로 찾기</h3>
      <div className="row" role="group" aria-label="진료 분야로 동물병원 찾기">
        {HOSPITAL_FIELD_SEARCH.map(h => <a key={h.url} className="health-chip" href={h.url} {...ext}>{h.label}</a>)}
      </div>
      <p className="muted small">{HOSPITAL_SEARCH_NOTE}</p>
      <div className="row hospital-btns" role="group" aria-label="동물병원 예약">
        <a className="btn btn-secondary" href={HOSPITAL_BOOKING_SEARCH.url} {...ext}>{HOSPITAL_BOOKING_SEARCH.label}</a>
      </div>
      {/* 11/27 A5-1 — 예약 버튼 줄 바로 아래에서 펼침 (증상 정보와 같은 부품) */}
      <BookingMemo />
      <h3>가기 전에 전화로 확인할 것</h3>
      <ul className="health-checks" aria-label="전화로 확인할 것">{HOSPITAL_PHONE_CHECKS.map(t => <li key={t}>{t}</li>)}</ul>
      <p className="muted small">공공데이터의 동물병원 인허가 정보에는 진료 분야 · 24시간 · 입원 여부가 없어서, 지도 검색과 전화 확인으로 안내해요.</p>
    </section>}
  </DocPage>
}
