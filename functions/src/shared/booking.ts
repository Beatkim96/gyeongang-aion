// 예약 문의 메모 (A5-1 · 2026-11-27) — 보호자가 동물병원에 전화하기 전에 읽을 메모를 「템플릿으로」 만든다. AI 아님, 저장 안 함.
// 설계 docs/superpowers/specs/2026-11-27-a5-booking-design.md
// 🔴 CLAUDE.md 「하지 않는 것 — 법 때문」: 메모 문장에 판정·추정 없음. 보호자가 고른 사실(보인 모습·언제부터·원하는 때)만 나열한다.
//    「○○ 의심」 「○○ 같아요」 「위험해요」 같은 말은 템플릿 어디에도 없다 — test/booking.test.mjs 가 고정한다.
// 같은 메모 구조를 AI 전화 실험실(callLab.ts)도 입력으로 쓴다 — 실험실이 아는 사실 = 메모에 있는 사실.
import { SYMPTOMS } from "./symptoms";
import { ageMonths } from "./nutrition";
import { isYmd } from "./vetDocs";

/** 문의 종류 — 증상 말고도 예약 전화는 많다 (접종·검진·재진) */
export const BOOKING_REASONS = [
  { id: "symptom", label: "보인 모습이 있어 진료 문의" },
  { id: "vaccine", label: "예방접종" },
  { id: "checkup", label: "건강검진" },
  { id: "revisit", label: "재진 (다시 오라고 한 날)" },
  { id: "other", label: "기타" },
] as const;
export type BookingReason = (typeof BOOKING_REASONS)[number]["id"];

/** 증상 카드(shared/symptoms.ts) id → 보호자가 「본 모습」으로 읽는 말. 병명·판정이 아니라 눈에 보인 행동만.
 *  증상 카드가 늘면 여기도 늘린다 (test 가 빠진 id 를 잡는다) */
export const OBSERVED_PHRASE: Record<string, string> = {
  vomiting: "토함",
  diarrhea: "설사",
  appetite_loss: "밥을 덜 먹음",
  cough: "기침",
  itching: "자꾸 긁음",
  limping: "다리를 절음",
  drinking_more: "물을 많이 마심",
  lethargy: "평소보다 덜 움직임",
};

/** 메모 화면의 고르기 목록 — 증상 카드 순서 그대로 (검수 전이라 카드 본문은 안 보여도, 이름표는 보호자가 고르는 말이라 쓴다) */
export const OBSERVED_CHOICES: { id: string; label: string }[] =
  SYMPTOMS.filter((s) => OBSERVED_PHRASE[s.id]).map((s) => ({ id: s.id, label: OBSERVED_PHRASE[s.id] }));

export const WANT_TIMES = [
  { id: "any", label: "아무 때나" },
  { id: "morning", label: "오전" },
  { id: "afternoon", label: "오후" },
  { id: "evening", label: "저녁" },
] as const;
export type WantTime = (typeof WANT_TIMES)[number]["id"];

/** 글자 수 상한 — 화면 입력칸과 서버(callLab) 검사가 같이 쓴다 */
export const MEMO_LIMITS = { dogName: 20, breed: 30, since: 40, observed: 200, extraNote: 100 } as const;

/** 메모 한 장의 내용. 보호자가 고르거나 적은 것만 — 판정 칸은 없다 */
export type BookingMemo = {
  dogName: string;
  breed?: string;
  birthYm?: string; // "2022-03"
  weightKg?: number;
  reason: BookingReason;
  observedIds: string[]; // OBSERVED_PHRASE 의 키
  since?: string; // 「언제부터」 — 보호자가 적은 그대로
  observed?: string; // 「보호자가 본 것」 — 보호자가 적은 그대로
  wantDate?: string; // YYYY-MM-DD
  wantTime: WantTime;
  extraNote?: string; // 「병원에 물어볼 것」 — 보호자가 적은 그대로
};

const YM = /^\d{4}-\d{2}$/;
const clip = (v: unknown, max: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = v.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : undefined;
};

/** 밖에서 온 값(화면·서버 요청) → 메모 모양. 모양이 틀린 칸은 버린다. 이름이 없으면 null */
export function cleanBookingMemo(raw: unknown): BookingMemo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const dogName = clip(r.dogName, MEMO_LIMITS.dogName);
  if (!dogName) return null;
  const reason = BOOKING_REASONS.some((x) => x.id === r.reason) ? (r.reason as BookingReason) : "other";
  const wantTime = WANT_TIMES.some((x) => x.id === r.wantTime) ? (r.wantTime as WantTime) : "any";
  const ids = Array.isArray(r.observedIds) ? r.observedIds.filter((id): id is string => typeof id === "string" && id in OBSERVED_PHRASE) : [];
  const weight = typeof r.weightKg === "number" && Number.isFinite(r.weightKg) && r.weightKg > 0 && r.weightKg < 120 ? r.weightKg : undefined;
  const memo: BookingMemo = { dogName, reason, observedIds: [...new Set(ids)], wantTime };
  const breed = clip(r.breed, MEMO_LIMITS.breed);
  if (breed) memo.breed = breed;
  if (typeof r.birthYm === "string" && YM.test(r.birthYm)) memo.birthYm = r.birthYm;
  if (weight !== undefined) memo.weightKg = weight;
  const since = clip(r.since, MEMO_LIMITS.since);
  if (since) memo.since = since;
  const observed = clip(r.observed, MEMO_LIMITS.observed);
  if (observed) memo.observed = observed;
  if (isYmd(r.wantDate)) memo.wantDate = r.wantDate;
  const extraNote = clip(r.extraNote, MEMO_LIMITS.extraNote);
  if (extraNote) memo.extraNote = extraNote;
  return memo;
}

/** 「3살 2개월」 「5개월」 — 생년월이 이상하면 null */
export function ageText(birthYm: string | undefined, now = new Date()): string | null {
  if (!birthYm) return null;
  const m = ageMonths(birthYm, now);
  if (!Number.isFinite(m) || m < 0 || m > 12 * 30) return null;
  const y = Math.floor(m / 12);
  const mo = m % 12;
  if (y === 0) return `${mo}개월`;
  return mo === 0 ? `${y}살` : `${y}살 ${mo}개월`;
}

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
/** "2026-11-28" → 「11월 28일(토)」. 날짜 계산은 달력 날짜 그대로 (시간대 영향 없게 UTC 로 요일만) */
export function dateText(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dow = DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}월 ${d}일(${dow})`;
}

export function wantText(memo: Pick<BookingMemo, "wantDate" | "wantTime">): string {
  const time = WANT_TIMES.find((t) => t.id === memo.wantTime)?.label ?? "아무 때나";
  if (!memo.wantDate) return memo.wantTime === "any" ? "가장 빠른 때" : `가장 빠른 날 ${time}`;
  return memo.wantTime === "any" ? `${dateText(memo.wantDate)} 아무 때나` : `${dateText(memo.wantDate)} ${time}`;
}

/** 강아지 한 줄 — 「콩이 / 말티즈 / 3살 2개월 / 8kg」 */
export function dogLine(memo: BookingMemo, now = new Date()): string {
  const parts = [memo.dogName];
  if (memo.breed) parts.push(memo.breed);
  const age = ageText(memo.birthYm, now);
  if (age) parts.push(age);
  if (memo.weightKg !== undefined) parts.push(`${Math.round(memo.weightKg * 10) / 10}kg`);
  return parts.join(" / ");
}

export function observedList(memo: Pick<BookingMemo, "observedIds">): string[] {
  return memo.observedIds.map((id) => OBSERVED_PHRASE[id]).filter(Boolean);
}

/** 전화할 때 읽을 메모 — 줄 목록. 보호자가 고르지 않은 줄은 빠진다 */
export function bookingMemoLines(memo: BookingMemo, now = new Date()): string[] {
  const reason = BOOKING_REASONS.find((r) => r.id === memo.reason)?.label ?? "기타";
  const lines = ["안녕하세요, 진료 예약 문의드려요.", `· 강아지: ${dogLine(memo, now)}`, `· 문의: ${reason}`];
  const seen = observedList(memo);
  if (seen.length > 0) lines.push(`· 보인 모습: ${seen.join(", ")}`);
  if (memo.since) lines.push(`· 언제부터: ${memo.since}`);
  if (memo.observed) lines.push(`· 보호자가 본 것: ${memo.observed}`);
  lines.push(`· 원하는 때: ${wantText(memo)}`);
  if (memo.extraNote) lines.push(`· 여쭤볼 것: ${memo.extraNote}`);
  lines.push("예약이 되면 날짜·시간과 챙겨 갈 것을 알려 주세요.");
  return lines;
}

export function bookingMemoText(memo: BookingMemo, now = new Date()): string {
  return bookingMemoLines(memo, now).join("\n");
}

/** 템플릿이 스스로 쓰면 안 되는 말 — 판정·추정·처방. 시험이 메모 전체(보호자 글 제외)를 이 목록으로 검사한다 (엄격) */
export const JUDGEMENT_WORDS = ["의심", "진단", "같아요", "것 같", "추정", "가능성", "질환", "병이", "위험", "비만", "처방", "약을", "복용", "투약", "괜찮", "정상", "이상 없"] as const;

/** AI 상담원(callLab) 한 마디에서 걸러 낼 말 — 건강 판정·증상 해석·약. 「그 시간 괜찮아요」 「좋을 것 같아요」 같은 예약 말은 막지 않게
 *  메모 목록보다 좁다. 걸리면 서버가 그 마디를 「보호자 확인 후 다시 연락」 문장으로 바꾼다.
 *  🔴 낱말 목록은 두 번째 그물일 뿐이다 — 「장염 같습니다」처럼 병명+추정은 낱말로 못 가린다. 첫 번째는 프롬프트 */
export const AGENT_BLOCKED_WORDS = ["의심", "진단", "추정", "가능성", "질환", "병명", "처방", "복용", "투약", "약을", "약은", "약이", "약도", "약물", "약 이름", "용량", "위험", "심각", "비만", "때문인 것", "때문일", "원인은", "원인이"] as const;

/** 막힌 낱말과 글자가 겹치지만 판정·약이 아닌 예약 말 — 검사 전에 뺀다.
 *  2026-11-27 검토: 「예약을」 안에 「약을」이 들어 있어서 「예약을 하고 싶어요」가 통째로 막혔다 (「준비만」 ⊃ 「비만」, 「진단서」 ⊃ 「진단」도 같은 꼴) */
export const AGENT_SAFE_PHRASES = ["예약", "준비만", "진단서"] as const;

/** AI 상담원 한 마디에서 막힌 낱말 찾기. 띄어쓰기를 지우고 본다 (「의 심」 「약 을」로 빠져나가지 못하게) */
export function findAgentBlockedWords(text: string): string[] {
  let t = text.replace(/\s+/g, "");
  for (const p of AGENT_SAFE_PHRASES) t = t.split(p).join("·");
  return AGENT_BLOCKED_WORDS.filter((w) => t.includes(w.replace(/\s+/g, "")));
}

export function findJudgementWords(text: string, words: readonly string[] = JUDGEMENT_WORDS): string[] {
  return words.filter((w) => text.includes(w));
}
