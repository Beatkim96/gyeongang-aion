// 낱말 검색 nameTokens (2026-11-25) — 「덴티」처럼 이름 중간 낱말로 찾기. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import fk from "../lib/shared/foodKey.js";

const { foodNameKey, foodNameTokens, foodTokenQuery, mergeById, NAME_TOKEN_MAX_LEN, NAME_TOKENS_MAX } = fk;

test("브랜드를 앞에 붙인 공식 제품 — 라인명 「덴티」로 찾힌다", () => {
  const tokens = foodNameTokens("로얄캐닌 덴티 스몰 독", "로얄캐닌");
  for (const q of ["로얄", "로얄캐닌", "덴티", "덴티 스몰", "스몰", "스몰독"]) {
    assert.ok(tokens.includes(foodTokenQuery(q)), `${q} 가 없음`);
  }
  // 낱말 중간에서 시작하는 글자는 넣지 않는다
  assert.ok(!tokens.includes("티스"));
  assert.ok(!tokens.includes("캐닌"));
});

test("검색어 정규화가 nameKey 와 같다 — 대소문자·공백·기호 무시", () => {
  const tokens = foodNameTokens("ANF 6Free 플러스 (2kg)", null);
  assert.ok(tokens.includes(foodTokenQuery("6free")));
  assert.ok(tokens.includes(foodTokenQuery("플러스")));
  assert.ok(tokens.includes(foodTokenQuery("2kg")));
  assert.equal(foodTokenQuery(" 덴-티 "), foodNameKey("덴티"));
});

test("한글과 영문이 붙어 있어도 끊는다", () => {
  const tokens = foodNameTokens("웰츠독adult", "");
  assert.ok(tokens.includes("adult"));
  assert.ok(tokens.includes("웰츠"));
});

test("극단값 — 빈 이름 · 한 글자 · 너무 긴 이름", () => {
  assert.deepEqual(foodNameTokens("", null), []);
  assert.deepEqual(foodNameTokens(undefined), []);
  assert.deepEqual(foodNameTokens("독"), []); // 2글자 미만은 검색도 안 한다
  const long = Array.from({ length: 60 }, (_, i) => `낱말${i}번`).join(" ");
  const tokens = foodNameTokens(long, "브랜드");
  assert.ok(tokens.length <= NAME_TOKENS_MAX);
  assert.ok(tokens.every((t) => typeof t === "string" && t.length >= 2 && t.length <= NAME_TOKEN_MAX_LEN));
  // 개수 제한에 걸려도 짧은 앞부분부터 채우므로 브랜드도 2글자로는 찾힌다
  assert.ok(tokens.includes("낱말"));
  assert.ok(tokens.includes("브랜"));
  assert.equal(new Set(tokens).size, tokens.length);
});

test("foodTokenQuery — 2글자 미만·12글자 초과는 null (nameKey 앞부분 검색만)", () => {
  assert.equal(foodTokenQuery("덴"), null);
  assert.equal(foodTokenQuery("!!"), null);
  assert.equal(foodTokenQuery("가".repeat(13)), null);
  assert.equal(foodTokenQuery("가".repeat(12)), "가".repeat(12));
});

test("mergeById — 앞 목록 순서 그대로, 뒤에서 처음 보는 것만", () => {
  const a = [{ id: "1" }, { id: "2" }];
  const b = [{ id: "2" }, { id: "3" }, { id: "3" }];
  assert.deepEqual(mergeById(a, b).map((x) => x.id), ["1", "2", "3"]);
  assert.deepEqual(mergeById([], []), []);
});
