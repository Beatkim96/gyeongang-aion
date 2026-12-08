// 예약 문의 메모 (A5-1) — 템플릿이 판정·추정 말을 스스로 쓰지 않는지, 고른 것만 들어가는지. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import booking from "../lib/shared/booking.js";
import symptoms from "../lib/shared/symptoms.js";

const {
  bookingMemoText, bookingMemoLines, cleanBookingMemo, ageText, dateText, wantText, findJudgementWords,
  JUDGEMENT_WORDS, OBSERVED_PHRASE, OBSERVED_CHOICES, BOOKING_REASONS, WANT_TIMES, MEMO_LIMITS,
} = booking;
const { SYMPTOMS } = symptoms;

const NOW = new Date(2026, 10, 27); // 2026-11-27 (지역 시간 — ageMonths 와 같은 기준)
const base = { dogName: "콩이", reason: "symptom", observedIds: [], wantTime: "any" };

test("증상 카드마다 「본 모습」 말이 있다 — 카드가 늘면 여기서 잡힌다", () => {
  for (const s of SYMPTOMS) assert.ok(OBSERVED_PHRASE[s.id], `${s.id} 의 본 모습 말이 없음`);
  assert.equal(OBSERVED_CHOICES.length, SYMPTOMS.length);
});

test("템플릿의 모든 고정 문장·고르기 말에 판정·추정 낱말이 없다", () => {
  const fixed = [
    ...Object.values(OBSERVED_PHRASE), ...BOOKING_REASONS.map((r) => r.label), ...WANT_TIMES.map((t) => t.label),
  ];
  for (const t of fixed) assert.deepEqual(findJudgementWords(t), [], t);
  // 보호자 글 없이, 모든 종류 × 모든 본 모습 × 모든 시간대 조합
  const allIds = Object.keys(OBSERVED_PHRASE);
  for (const r of BOOKING_REASONS) for (const w of WANT_TIMES) {
    const text = bookingMemoText({ ...base, reason: r.id, observedIds: allIds, wantTime: w.id, wantDate: "2026-11-28", breed: "말티즈", birthYm: "2022-03", weightKg: 8 }, NOW);
    assert.deepEqual(findJudgementWords(text), [], text);
  }
});

test("findJudgementWords — 판정 말을 잡는다 (시험이 헛돌지 않는지)", () => {
  assert.deepEqual(findJudgementWords("장염 의심돼요"), ["의심"]);
  assert.ok(findJudgementWords("비만인 것 같아요").includes("비만"));
  assert.ok(JUDGEMENT_WORDS.length > 5);
});

test("메모 — 고른 줄만, 순서대로", () => {
  const lines = bookingMemoLines({
    ...base, breed: "말티즈", birthYm: "2022-03", weightKg: 8.04, observedIds: ["vomiting", "diarrhea"],
    since: "어제 저녁부터", observed: "아침에 두 번 토했어요", wantDate: "2026-11-28", wantTime: "morning", extraNote: "주차 되는지",
  }, NOW);
  assert.deepEqual(lines, [
    "안녕하세요, 진료 예약 문의드려요.",
    "· 강아지: 콩이 / 말티즈 / 4살 8개월 / 8kg",
    "· 문의: 보인 모습이 있어 진료 문의",
    "· 보인 모습: 토함, 설사",
    "· 언제부터: 어제 저녁부터",
    "· 보호자가 본 것: 아침에 두 번 토했어요",
    "· 원하는 때: 11월 28일(토) 오전",
    "· 여쭤볼 것: 주차 되는지",
    "예약이 되면 날짜·시간과 챙겨 갈 것을 알려 주세요.",
  ]);
});

test("메모 — 아무것도 안 고르면 이름·문의·원하는 때만 (빈 줄 없음)", () => {
  const lines = bookingMemoLines({ ...base, reason: "vaccine" }, NOW);
  assert.deepEqual(lines, [
    "안녕하세요, 진료 예약 문의드려요.",
    "· 강아지: 콩이",
    "· 문의: 예방접종",
    "· 원하는 때: 가장 빠른 때",
    "예약이 되면 날짜·시간과 챙겨 갈 것을 알려 주세요.",
  ]);
});

test("ageText — 0개월 · 딱 몇 살 · 이상한 값", () => {
  assert.equal(ageText("2026-11", NOW), "0개월");
  assert.equal(ageText("2026-06", NOW), "5개월");
  assert.equal(ageText("2023-11", NOW), "3살");
  assert.equal(ageText("2027-01", NOW), null); // 미래
  assert.equal(ageText("엉터리", NOW), null);
  assert.equal(ageText(undefined, NOW), null);
});

test("dateText · wantText", () => {
  assert.equal(dateText("2026-11-30"), "11월 30일(월)");
  assert.equal(wantText({ wantTime: "evening" }), "가장 빠른 날 저녁");
  assert.equal(wantText({ wantDate: "2026-12-01", wantTime: "any" }), "12월 1일(화) 아무 때나");
});

test("cleanBookingMemo — 이름 없으면 null, 모르는 값·긴 글·틀린 날짜는 버리거나 자른다", () => {
  assert.equal(cleanBookingMemo(null), null);
  assert.equal(cleanBookingMemo({ dogName: "  " }), null);
  const m = cleanBookingMemo({
    dogName: " 콩이 ", reason: "diagnose", wantTime: "midnight", observedIds: ["vomiting", "cancer", "vomiting", 3],
    weightKg: 500, birthYm: "2022/03", wantDate: "2026-02-30", observed: "가".repeat(500), since: "  어제  부터 ", diagnosis: "장염",
  });
  assert.deepEqual(Object.keys(m).sort(), ["dogName", "observed", "observedIds", "reason", "since", "wantTime"]);
  assert.equal(m.dogName, "콩이");
  assert.equal(m.reason, "other");
  assert.equal(m.wantTime, "any");
  assert.deepEqual(m.observedIds, ["vomiting"]);
  assert.equal(m.observed.length, MEMO_LIMITS.observed);
  assert.equal(m.since, "어제 부터");
});
