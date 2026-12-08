// 건강 정보 묶음 (2026-11-26 A8) — 검수 전 항목은 화면에 안 나가고, 금지 문구가 없어야 한다. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import hi from "../lib/shared/healthInfo.js";
import sym from "../lib/shared/symptoms.js";

const { SUPPLEMENTS, SUPPLEMENT_NOTES, SUPPLEMENT_DISCLAIMER, GUIDE_STAGES, STAGE_DISCLAIMER, guideStageForMonths,
  HOSPITAL_CONDITION_SEARCH, HOSPITAL_FIELD_SEARCH, HOSPITAL_PHONE_CHECKS, HOSPITAL_SEARCH_NOTE } = hi;
const { reviewedOnly } = sym;

const allLines = [...SUPPLEMENTS.flatMap((s) => s.lines), ...SUPPLEMENT_NOTES, ...GUIDE_STAGES.flatMap((s) => s.lines)];

test("2026-12-02 검수 끝 — 영양제 · 주의 · 시기별 안내가 전부 화면에 나간다", () => {
  assert.equal(reviewedOnly(SUPPLEMENTS).length, SUPPLEMENTS.length);
  assert.equal(reviewedOnly(SUPPLEMENT_NOTES).length, SUPPLEMENT_NOTES.length);
  assert.equal(reviewedOnly(GUIDE_STAGES).length, GUIDE_STAGES.length);
});

test("모든 문장에 출처(https)가 하나 이상, id 는 겹치지 않는다", () => {
  for (const l of allLines) {
    assert.ok(l.sources.length > 0, l.text);
    for (const s of l.sources) assert.match(s.url, /^https:\/\//, l.text);
  }
  assert.equal(new Set(SUPPLEMENTS.map((s) => s.id)).size, SUPPLEMENTS.length);
  assert.equal(new Set(GUIDE_STAGES.map((s) => s.id)).size, GUIDE_STAGES.length);
});

test("🔴 효과 · 판정 · 질병 추정 · 용량 · 추천 문구가 없다 (병원 찾기 문장 포함)", () => {
  const banned = /효과|효능|좋아|개선|예방|치료|비만|과체중|의심|괜찮|안전해|추천|\d\s*mg|용량|하루\s*\d|먹이세요/;
  const texts = [
    ...allLines.map((l) => l.text),
    ...SUPPLEMENTS.flatMap((s) => [s.name, ...s.aka]),
    ...GUIDE_STAGES.flatMap((s) => [s.title, s.when]),
    SUPPLEMENT_DISCLAIMER, STAGE_DISCLAIMER, HOSPITAL_SEARCH_NOTE, ...HOSPITAL_PHONE_CHECKS,
    ...HOSPITAL_CONDITION_SEARCH.map((h) => h.label), ...HOSPITAL_FIELD_SEARCH.map((h) => h.label),
  ];
  for (const t of texts) assert.doesNotMatch(t, banned, t);
});

test("영양제 칸은 특정 제품과 이어지지 않는다 — 링크는 출처뿐", () => {
  for (const s of SUPPLEMENTS) assert.deepEqual(Object.keys(s).sort(), ["aka", "id", "lines", "name", "reviewed"]);
});

test("월령 → 시기 칸: 극단값 · 경계", () => {
  assert.equal(guideStageForMonths(0), "social");
  assert.equal(guideStageForMonths(2), "social");
  assert.equal(guideStageForMonths(3), "puppy");
  assert.equal(guideStageForMonths(8), "puppy");
  assert.equal(guideStageForMonths(9), "young");
  assert.equal(guideStageForMonths(47), "young");
  assert.equal(guideStageForMonths(48), "adult");
  assert.equal(guideStageForMonths(200), "adult"); // 노령기는 나이로 고르지 않는다
  assert.equal(guideStageForMonths(NaN), null);
  assert.equal(guideStageForMonths(-1), null);
  for (const id of ["social", "puppy", "young", "adult"]) assert.ok(GUIDE_STAGES.some((s) => s.id === id), id);
});

test("병원 찾기 — 카카오맵 검색 주소, 검색어 하나만 인코딩 (특정 병원 아님)", () => {
  for (const h of [...HOSPITAL_CONDITION_SEARCH, ...HOSPITAL_FIELD_SEARCH]) {
    const u = new URL(h.url);
    assert.equal(u.origin + u.pathname, "https://map.kakao.com/");
    assert.equal(u.searchParams.get("q"), h.query);
    assert.equal([...u.searchParams.keys()].length, 1);
  }
  assert.ok(HOSPITAL_CONDITION_SEARCH.some((h) => h.query.includes("24시")));
  assert.ok(HOSPITAL_CONDITION_SEARCH.some((h) => h.query.includes("입원")));
});
