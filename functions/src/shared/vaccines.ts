// 예방접종 일정 (2026-11-25 멘토 요청 — 똑닥처럼 다음 접종을 알려 주기). 🔴 출처 있는 고정 일정만, AI 로 만들지 않는다.
// 화면(/dogs/:id/vaccines · 홈 「다음 접종」)과 서버(vaccineTick 알림)가 같이 쓴다. 시험: functions/test/vaccines.test.mjs
//
// 규칙 (CLAUDE.md · 스펙 6절)
//   - 「○○ 예방을 위한 백신」까지만. 효과·필요성 판단 문장 없음. 출처 문장을 옮기는 건 OK
//   - 일정은 「출처에 적힌 주령·간격」을 옮긴 참고값 — 「권장」은 우리 말이 아니다. 병원이 정한 날이 먼저 — 기록마다 nextDue 로 덮어쓸 수 있다
//   - 강아지에게 맞히라/맞히지 말라고 정하지 않는다. 날짜 계산만
//   - 🔴 날짜를 계산하는 건 출처가 확인된 핵심 백신(종합 · 광견병, calcDates)만 (2026-11-29 법·문구 점검 H3).
//     선택 백신 4종은 맞힐지부터 병원과 정하는 거라 날짜를 만들지 않는다 — 기록에 병원이 정한 날(nextDue)을 적었을 때만 그 날을 쓴다
//     (화면 · 홈 카드 · vaccineTick 알림 모두 같은 nextDue 를 거쳐서 같이 따른다)
//
// 출처
//   - WSAVA 2024 백신 지침 (Squires 외, J Small Anim Pract 2024, doi 10.1111/jsap.13718) — 주령·간격·성견 주기의 기준.
//     WSAVA 누리집 스페인어판 PDF 본문으로 확인 (2026-11-25): 6~8주 시작 · 2~4주 간격 · 마지막 16주 이후 · 26주 한 번 더 ·
//     핵심 백신은 3년보다 자주 맞히지 않음 · 렙토는 2~4주 간격 2번 뒤 매년 · 선택 백신은 보통 매년 · 코로나(CCoV)는 권하지 않음
//   - 광견병: 서울시 · 강원도 동물위생시험소 안내 — 3개월령 이상, 매년. 법 근거는 가축전염병 예방법 제15조(시장·군수·구청장의 예방주사 명령)
//   - 국내 병원에서 흔한 차수(켄넬코프 10주 · 인플루엔자 14주 · 코로나 6주 시작)는 동물약국 안내 표 — 근거가 약해서 「예시」로만 쓴다.
//     scheduleText 글로만 보여 주고 날짜 계산에는 안 쓴다 (calcDates false)
// 렙토: WSAVA 2024 영어 원문 표 1 (2026-11-29 글자로 확인) 「Initial dose is usually from 8 weeks of age. Follow the advice in the product leaflet about when to start. A second dose is given 2 to 4 weeks later」.
//   날짜는 계속 계산하지 않는다 (11/29 진기) — 기록이 하나면 기초 접종 첫 번째인지 매년 접종인지 알 수 없다(2~4주 뒤와 1년 뒤가 갈림). 국내는 캐니샷 렙토(단독 백신) 기사만 확인:
//   「초회 2~4주 간격으로 2회 접종한다. 이후 매년 보강접종이 권고된다」 https://www.dailyvet.co.kr/print?id=286744 — 기사(2차 자료)라 제품 설명서와 시작 주령은 여전히 확인 못 함

import type { TimestampLike } from "./types";

export type VaccineSource = { title: string; url: string };

export const VACCINE_IDS = ["dhpp", "rabies", "lepto", "kennel", "influenza", "corona"] as const;
export type VaccineId = (typeof VACCINE_IDS)[number];

export type VaccineInfo = {
  id: VaccineId;
  /** 화면·알림에 쓰는 이름 */
  name: string;
  /** 영문 약어 — 병원 수첩에 적힌 이름과 맞춰 보기용 */
  abbr: string;
  /** 핵심(core) 백신 — WSAVA 분류. 광견병은 국내 법 근거가 있어 핵심으로 둔다 */
  core: boolean;
  /** 날짜를 계산하는지 — 출처가 확인된 핵심 백신(종합 · 광견병)만 true. false 면 병원이 정한 날(nextDue)만 쓴다 (11/29 H3) */
  calcDates: boolean;
  /** 출처에 적힌 첫 접종 주령 (calcDates 일 때만 날짜 계산에 쓴다) */
  firstWeeks: number;
  /** 기초 접종 횟수. null = 횟수 대신 seriesUntilWeeks 주령까지 이어서 (종합백신) */
  seriesDoses: number | null;
  /** 기초 접종을 이어 가는 마지막 주령 — 이 주령 전에 맞았으면 한 번 더 */
  seriesUntilWeeks: number | null;
  /** 기초 접종 사이 간격(주) — 출처가 「2~4주」면 가운데 값 */
  seriesIntervalWeeks: number;
  /** 기초 접종을 마친 뒤 한 번 더 맞는 주령 (종합백신 26주). 없으면 null */
  boosterWeeks: number | null;
  /** 성견 추가 접종 주기(개월) */
  adultIntervalMonths: number;
  /** 화면에 그대로 보여 주는 한 줄들 */
  scheduleText: string;
  adultText: string;
  description: string;
  note?: string;
  sources: VaccineSource[];
};

const WSAVA: VaccineSource = {
  title: "WSAVA 2024 Guidelines for the Vaccination of Dogs and Cats (J Small Anim Pract, doi 10.1111/jsap.13718)",
  url: "https://wsava.org/global-guidelines/vaccination-guidelines/",
};
const SEOUL_RABIES: VaccineSource = {
  title: "서울특별시 동물보호과 — 동물방역 안내 (광견병)",
  url: "https://news.seoul.go.kr/env/archives/219321",
};
const GANGWON_RABIES: VaccineSource = {
  title: "강원특별자치도 동물위생시험소 — 광견병",
  url: "https://state.gwd.go.kr/veterinary/veterinary/cow/hydrophobia",
};
const LAW_LIVESTOCK: VaccineSource = {
  title: "가축전염병 예방법 제15조 (검사·주사 등 조치명령) — 국가법령정보센터",
  url: "https://www.law.go.kr/법령/가축전염병예방법",
};
const KR_PHARMACY: VaccineSource = {
  title: "국내 접종 차수 예시 — 더파머시(동물약국) 강아지 예방접종 안내",
  url: "https://www.thepharmacy.co.kr/강아지-예방접종",
};

export const VACCINE_DISCLAIMER = "접종 일정은 병원마다 다를 수 있어요. 수의사와 정한 일정이 먼저예요";

export const VACCINES: VaccineInfo[] = [
  {
    id: "dhpp", name: "종합백신", abbr: "DHPP · DHPPL", core: true, calcDates: true,
    firstWeeks: 6, seriesDoses: null, seriesUntilWeeks: 16, seriesIntervalWeeks: 3, boosterWeeks: 26, adultIntervalMonths: 36,
    scheduleText: "생후 6~8주에 시작해 2~4주 간격, 마지막은 16주 이후. 26주 무렵 한 번 더",
    adultText: "그 뒤로는 3년보다 자주 맞히지 않는다고 적혀 있어요 (WSAVA). 국내 병원은 매년 맞히기도 해요",
    description: "홍역(디스템퍼) · 전염성 간염(아데노바이러스) · 파보바이러스 예방을 위한 백신이에요. 국내에서는 파라인플루엔자 · 렙토스피라가 함께 든 제품(DHPPL)도 써요.",
    sources: [WSAVA, KR_PHARMACY],
  },
  {
    id: "rabies", name: "광견병", abbr: "Rabies", core: true, calcDates: true,
    firstWeeks: 12, seriesDoses: 1, seriesUntilWeeks: null, seriesIntervalWeeks: 0, boosterWeeks: null, adultIntervalMonths: 12,
    scheduleText: "생후 3개월 이상에 한 번",
    adultText: "그 뒤로 매년 한 번 (서울시 · 강원도 안내)",
    description: "광견병 예방을 위한 백신이에요. 광견병은 사람과 동물이 함께 걸리는 법정 감염병이에요.",
    note: "국내에서는 가축전염병 예방법 제15조에 따라 시장 · 군수 · 구청장이 예방주사를 명할 수 있어요. 봄 · 가을에 지자체가 접종을 지원하기도 해요 — 사는 지역 구청 · 시청 안내에서 볼 수 있어요.",
    sources: [SEOUL_RABIES, GANGWON_RABIES, LAW_LIVESTOCK, WSAVA],
  },
  {
    id: "lepto", name: "렙토스피라", abbr: "Lepto", core: false, calcDates: false,
    firstWeeks: 8, seriesDoses: 2, seriesUntilWeeks: null, seriesIntervalWeeks: 3, boosterWeeks: null, adultIntervalMonths: 12,
    scheduleText: "보통 생후 8주부터 시작해 2~4주 간격으로 두 번 (WSAVA — 시작 시기는 제품 설명서를 따른다고 적혀 있어요)",
    adultText: "그 뒤로 매년 (WSAVA)",
    description: "렙토스피라증 예방을 위한 백신이에요.",
    note: "WSAVA 는 렙토스피라증이 흔한 지역에서는 핵심 백신으로 봐요. 종합백신(DHPPL)에 들어 있으면 따로 맞지 않기도 해요.",
    sources: [WSAVA],
  },
  {
    id: "kennel", name: "켄넬코프", abbr: "Bordetella · CPiV", core: false, calcDates: false,
    firstWeeks: 10, seriesDoses: 2, seriesUntilWeeks: null, seriesIntervalWeeks: 2, boosterWeeks: null, adultIntervalMonths: 12,
    scheduleText: "국내에서는 생후 10주 무렵부터 2주 간격으로 두 번 맞히기도 해요",
    adultText: "그 뒤로 매년 (WSAVA — 선택 백신은 보통 매년)",
    description: "보르데텔라 · 파라인플루엔자 바이러스로 생기는 호흡기 감염(켄넬코프) 예방을 위한 백신이에요.",
    sources: [WSAVA, KR_PHARMACY],
  },
  {
    id: "influenza", name: "인플루엔자", abbr: "CIV", core: false, calcDates: false,
    firstWeeks: 14, seriesDoses: 2, seriesUntilWeeks: null, seriesIntervalWeeks: 2, boosterWeeks: null, adultIntervalMonths: 12,
    scheduleText: "국내에서는 생후 14주 무렵부터 2주 간격으로 두 번 맞히기도 해요",
    adultText: "그 뒤로 매년 (WSAVA — 선택 백신은 보통 매년)",
    description: "개 인플루엔자 예방을 위한 백신이에요.",
    note: "WSAVA 는 다른 개와 함께 지내는 일이 많은 개(호텔 · 유치원 등)에게 권한다고 적었어요.",
    sources: [WSAVA, KR_PHARMACY],
  },
  {
    id: "corona", name: "코로나 장염", abbr: "CCoV", core: false, calcDates: false,
    firstWeeks: 6, seriesDoses: 2, seriesUntilWeeks: null, seriesIntervalWeeks: 2, boosterWeeks: null, adultIntervalMonths: 12,
    scheduleText: "국내에서는 생후 6주 무렵부터 2주 간격으로 두 번 맞히기도 해요",
    adultText: "맞힌다면 매년 (국내 안내)",
    description: "개 코로나바이러스 장염 예방을 위한 백신이에요. 사람 코로나19 와는 다른 바이러스예요.",
    note: "WSAVA 2024 지침은 이 백신을 권하지 않는 백신으로 분류했어요.",
    sources: [WSAVA, KR_PHARMACY],
  },
];

// dogs/{dogId}/vaccines/{id} — 예방접종 기록 (2026-11-25). 가족(멤버)이 읽고, 남긴 본인만 고치고 지운다 (규칙).
export type VaccineRecord = {
  vaccineId: VaccineId;
  at: string; // 맞은 날 YYYY-MM-DD (보호자가 고른다 — 서버 시간 아님)
  nextDue?: string; // 병원이 정해 준 다음 날 YYYY-MM-DD (선택). 있으면 계산보다 먼저
  memo?: string; // 100자 이하 (병원 이름 등)
  by: string; // 🔴 남긴 사람 — 본인만
  createdAt: TimestampLike; // 서버 시간만 (규칙: request.time)
};
export const VACCINE_MEMO_MAX = 100;

export function findVaccine(id: string | null | undefined): VaccineInfo | undefined {
  return VACCINES.find((v) => v.id === id);
}

export function isVaccineId(id: unknown): id is VaccineId {
  return typeof id === "string" && (VACCINE_IDS as readonly string[]).includes(id);
}

// ── 날짜 (YYYY-MM-DD 글자) ──────────────────────────────────────────────
// 시간대가 끼면 하루씩 어긋난다 — 날짜는 전부 UTC 자정으로 바꿔 계산하고 다시 글자로 돌린다. 「오늘」은 부르는 쪽이 서울 날짜로 넘긴다

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export function isYmd(s: unknown): s is string {
  if (typeof s !== "string") return false;
  const m = YMD.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function toMs(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}
function fromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
export function addDays(ymd: string, n: number): string {
  return fromMs(toMs(ymd) + n * DAY_MS);
}
/** 달 더하기 — 없는 날(1/31 + 1달)은 그달 마지막 날로 */
export function addMonths(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return fromMs(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last)));
}
/** b - a (일) */
export function daysBetween(a: string, b: string): number {
  return Math.round((toMs(b) - toMs(a)) / DAY_MS);
}
/**
 * 생년월 "2024-03" → 그달 15일. 태어난 날은 모르니 달 가운데로 본다 (2026-11-29 점검 B13).
 * 예전엔 1일로 봐서 월말에 태어난 강아지의 주령이 최대 4주 **많게** 잡혀(주석은 반대로 「어리게」라고 적혀 있었다)
 * 「기초 접종 중 → 3주 뒤 한 번 더」를 건너뛰고 26주 일정으로 넘어갈 수 있었다. 15일이면 어긋남이 앞뒤 2주 안이다.
 * 화면은 「무렵」으로만 보여 주고, 병원이 정해 준 날(nextDue)이 있으면 그걸 먼저 쓴다
 */
export function birthDay(birthYm: string | null | undefined): string | null {
  if (typeof birthYm !== "string" || !/^\d{4}-\d{2}$/.test(birthYm)) return null;
  const day = `${birthYm}-15`;
  return isYmd(day) ? day : null;
}

// ── 다음 접종 계산 ─────────────────────────────────────────────────────

/** 계산에 쓰는 기록 모양 — dogs/{dogId}/vaccines 문서의 일부 */
export type VaccineDose = { vaccineId: string; at: string; nextDue?: string | null };

/**
 * 다음 예정일이 어디서 나왔는지
 * - override: 마지막 기록에 사용자가 적은 날 (병원이 정해 준 날)
 * - series: 기초 접종 중 — 마지막 접종 + 간격
 * - booster: 기초 접종 뒤 26주 접종 (종합백신)
 * - adult: 성견 추가 접종 — 마지막 접종 + 주기
 * - first: 아직 기록이 없는 어린 강아지가 출처에 적힌 첫 접종 주령이 되는 날 (🔴 알림·홈에는 쓰지 않는다 — 이미 맞았는데 안 적었을 수 있다)
 * - askVet: 선택 백신(calcDates false)이라 날짜를 만들지 않음 — 맞힐지 · 언제 맞힐지는 병원과 정한다. due 는 null
 * - none: 계산할 수 없음 (기록 없는 성견 · 생년월 모름)
 */
export type DueBasis = "override" | "series" | "booster" | "adult" | "first" | "askVet" | "none";
export type NextDue = { due: string | null; basis: DueBasis; last: string | null; doses: number };

/** 첫 접종 주령 날짜를 보여 주는 나이 상한 — 1살이 넘었는데 기록이 없으면 언제 맞았는지 모르니 날짜를 만들지 않는다 */
const PUPPY_WEEKS = 52;

export function nextDue(info: VaccineInfo, birthYm: string | null | undefined, records: VaccineDose[], today: string): NextDue {
  const doses = records.filter((r) => r.vaccineId === info.id && isYmd(r.at)).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const birth = birthDay(birthYm);
  const weeksAt = (ymd: string) => (birth ? daysBetween(birth, ymd) / 7 : Infinity);
  // 선택 백신 — 병원이 정한 날만 (11/29 H3). 근거 약한 주령 · 간격으로 날짜를 만들지 않는다
  if (!info.calcDates) {
    const lastDose = doses[doses.length - 1];
    if (lastDose && isYmd(lastDose.nextDue)) return { due: lastDose.nextDue, basis: "override", last: lastDose.at, doses: doses.length };
    return { due: null, basis: "askVet", last: lastDose?.at ?? null, doses: doses.length };
  }
  if (doses.length === 0) {
    if (birth && weeksAt(today) < PUPPY_WEEKS) return { due: addDays(birth, info.firstWeeks * 7), basis: "first", last: null, doses: 0 };
    return { due: null, basis: "none", last: null, doses: 0 };
  }
  const last = doses[doses.length - 1];
  const base = { last: last.at, doses: doses.length };
  if (isYmd(last.nextDue)) return { ...base, due: last.nextDue, basis: "override" };
  const ageAtLast = weeksAt(last.at);
  const puppyDoses = doses.filter((d) => weeksAt(d.at) < PUPPY_WEEKS).length;
  const inSeries = ageAtLast < PUPPY_WEEKS && info.seriesIntervalWeeks > 0 && (info.seriesDoses == null
    ? info.seriesUntilWeeks != null && ageAtLast < info.seriesUntilWeeks
    : puppyDoses < info.seriesDoses);
  if (inSeries) return { ...base, due: addDays(last.at, info.seriesIntervalWeeks * 7), basis: "series" };
  if (info.boosterWeeks != null && birth && ageAtLast < info.boosterWeeks) {
    const at26 = addDays(birth, info.boosterWeeks * 7);
    const minGap = addDays(last.at, Math.max(info.seriesIntervalWeeks, 2) * 7);
    return { ...base, due: at26 > minGap ? at26 : minGap, basis: "booster" };
  }
  return { ...base, due: addMonths(last.at, info.adultIntervalMonths), basis: "adult" };
}

/** 홈·알림용 — 기록이 있는 핵심 백신 · 병원 날짜를 적은 선택 백신 중 within 일 안에 오거나 지난 것. 가까운 순 */
export type DueItem = { vaccineId: VaccineId; name: string; due: string; daysLeft: number; basis: DueBasis };
export function dueVaccines(birthYm: string | null | undefined, records: VaccineDose[], today: string, within = 14): DueItem[] {
  const out: DueItem[] = [];
  for (const info of VACCINES) {
    const n = nextDue(info, birthYm, records, today);
    if (!n.due || n.basis === "first" || n.basis === "askVet" || n.basis === "none") continue;
    const daysLeft = daysBetween(today, n.due);
    if (daysLeft <= within) out.push({ vaccineId: info.id, name: info.name, due: n.due, daysLeft, basis: n.basis });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** 「종합백신 추가 접종 예정일이 3일 남았어요」 — 🔴 날짜 사실만. 맞혀야 한다·늦었다 같은 판정 없음 */
export function dueText(name: string, daysLeft: number): string {
  if (daysLeft > 0) return `${name} 추가 접종 예정일이 ${daysLeft}일 남았어요`;
  if (daysLeft === 0) return `${name} 추가 접종 예정일이 오늘이에요`;
  return `${name} 추가 접종 예정일에서 ${-daysLeft}일 지났어요`;
}
