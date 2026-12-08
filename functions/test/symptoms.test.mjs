// 증상 정보 사전 틀 (2026-10-27 기능 2차 3) — 검수 안 된 항목은 화면에 안 나가야 한다. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import sym from "../lib/shared/symptoms.js";

const { reviewedOnly, SYMPTOMS, EMERGENCY_SIGNS, HOSPITAL_SEARCH, HOSPITAL_BOOKING_SEARCH } = sym;

test("병원 예약 — 네이버 검색 주소, 검색어 「동물병원 네이버예약」 인코딩 (특정 병원 아님)", () => {
  const u = new URL(HOSPITAL_BOOKING_SEARCH.url);
  assert.equal(u.origin + u.pathname, "https://search.naver.com/search.naver");
  assert.equal(u.searchParams.get("query"), "동물병원 네이버예약");
  assert.equal([...u.searchParams.keys()].length, 1);
});

test("reviewedOnly — reviewed: true 만 남긴다", () => {
  assert.deepEqual(reviewedOnly([{ id: "a", reviewed: false }, { id: "b", reviewed: true }]).map((s) => s.id), ["b"]);
  assert.deepEqual(reviewedOnly([]), []);
});

test("검수된 항목은 출처가 하나 이상 있다 (지금은 0개여도 통과)", () => {
  for (const s of [...reviewedOnly(SYMPTOMS), ...reviewedOnly(EMERGENCY_SIGNS)]) assert.ok(s.sources.length > 0, JSON.stringify(s));
});

test("병원 찾기 — 카카오맵 검색어가 인코딩돼 있다 (특정 병원 아님)", () => {
  assert.equal(HOSPITAL_SEARCH[0].url, "https://map.kakao.com/?q=%EB%8F%99%EB%AC%BC%EB%B3%91%EC%9B%90");
  assert.equal(HOSPITAL_SEARCH[1].url, `https://map.kakao.com/?q=${encodeURIComponent("24시 동물병원")}`);
});

test("모든 항목(검수 전 포함) — 출처는 https 링크, id 는 겹치지 않는다", () => {
  for (const s of [...SYMPTOMS, ...EMERGENCY_SIGNS]) {
    assert.ok(s.sources.length > 0, JSON.stringify(s));
    for (const src of s.sources) assert.match(src.url, /^https:\/\//);
  }
  assert.equal(new Set(SYMPTOMS.map((s) => s.id)).size, SYMPTOMS.length);
});

test("🔴 판정·확률·약 용량 문구가 없다", () => {
  const banned = /괜찮|안전|가장 흔|가능성|추천|걱정\s*안|\d\s*mg|용량/;
  const texts = [
    ...EMERGENCY_SIGNS.map((s) => s.text),
    ...SYMPTOMS.flatMap((s) => [s.name, ...s.causeExamples, ...s.watchAtHome, ...s.vetSigns, ...s.avoid]),
  ];
  for (const t of texts) assert.doesNotMatch(t, banned, t);
});
