// 회원 탈퇴 확인 칸 (2026-11-29 법 점검 M8) — 이메일(대소문자 무시) 또는 이름이 같아야. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import account from "../lib/account.js";

const { confirmMatches, vetDocsChoice, AUTHOR_FIELDS } = account;
test("병원 서류 선택 — 없으면(예전 화면) 남김, 모르는 값은 거절", () => {
  assert.equal(vetDocsChoice(undefined), "keep");
  assert.equal(vetDocsChoice(null), "keep");
  assert.equal(vetDocsChoice("delete"), "delete");
  assert.equal(vetDocsChoice("keep"), "keep");
  for (const v of ["", "DELETE", true, 1, {}]) assert.equal(vetDocsChoice(v), null);
});
test("탈퇴 때 uid 를 찾는 칸마다 컬렉션 그룹 색인이 있고, 하나짜리 조회도 그대로다", () => {
  const { fieldOverrides } = JSON.parse(readFileSync(new URL("../../firestore.indexes.json", import.meta.url), "utf8"));
  for (const [group, field] of [...AUTHOR_FIELDS, ["vetDocs", "by"]]) {
    const found = fieldOverrides.find((o) => o.collectionGroup === group && o.fieldPath === field);
    assert.deepEqual(found?.indexes.map((i) => `${i.order} ${i.queryScope}`), ["ASCENDING COLLECTION", "ASCENDING COLLECTION_GROUP"], `${group}.${field}`);
  }
});

test("확인 칸 — 이메일·이름만, 빈 칸·다른 글자는 거절", () => {
  assert.equal(confirmMatches(" Me@Example.com ", "me@example.com", "보호자"), true);
  assert.equal(confirmMatches("보호자", "me@example.com", "보호자"), true);
  assert.equal(confirmMatches("보호", "me@example.com", "보호자"), false);
  assert.equal(confirmMatches("", "", ""), false);
  assert.equal(confirmMatches(undefined, "me@example.com", undefined), false);
  assert.equal(confirmMatches("x", undefined, undefined), false);
});
