// 가족 관리 (2026-11-26 점검 B1) — 처음 등록한 사람(members[0])만 코드를 바꾸고 가족을 내보낸다. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import family from "../lib/family.js";

const { canManage, canRemove, inviteCodeFrom, INVITE_ALPHABET } = family;

test("관리자 = members[0]", () => {
  assert.equal(canManage(["a", "b"], "a").ok, true);
  assert.equal(canManage(["a", "b"], "b").ok, false); // 합류한 가족
  assert.equal(canManage(["a"], "x").ok, false); // 남
  assert.equal(canManage(undefined, "a").ok, false);
  assert.equal(canManage([], "a").ok, false); // 아무도 없는 개 (0명)
});

test("내보내기 — 나 자신 · 없는 사람 · 관리자 아님은 안 된다", () => {
  assert.equal(canRemove(["a", "b", "c"], "a", "c").ok, true);
  assert.equal(canRemove(["a", "b"], "a", "a").ok, false);
  assert.equal(canRemove(["a", "b"], "a", "z").ok, false);
  assert.equal(canRemove(["a", "b"], "b", "a").ok, false); // 가족이 관리자를 내보내지 못함
  assert.equal(canRemove(["a", "b"], "a", "").ok, false);
});

test("초대 코드 — 6자리, 규칙의 ^[A-Z0-9]{6}$ 에 맞고 헷갈리는 글자 없음", () => {
  assert.equal(inviteCodeFrom([0, 0, 0, 0, 0, 0]), "AAAAAA");
  assert.equal(inviteCodeFrom([255, 255, 255, 255, 255, 255]).length, 6);
  for (let i = 0; i < 256; i++) assert.match(inviteCodeFrom([i, i + 1, i + 2, i + 3, i + 4, i + 5].map((n) => n % 256)), /^[A-Z0-9]{6}$/);
  assert.equal(/[01OI]/.test(INVITE_ALPHABET), false);
});

test("관리자 넘기기 — 대상이 맨 앞, 나머지 순서 그대로 (11/26)", () => {
  const { transferredMembers } = family;
  assert.deepEqual(transferredMembers(["a", "b", "c"], "c"), ["c", "a", "b"]);
  assert.deepEqual(transferredMembers(["a", "b"], "b"), ["b", "a"]);
});

test("완전 삭제 — 나 혼자일 때만 (11/26)", () => {
  const { canDelete } = family;
  assert.equal(canDelete(["a"], "a").ok, true);
  assert.equal(canDelete(["a", "b"], "a").code, "failed-precondition"); // 가족이 있으면 넘기고 빠지기
  assert.equal(canDelete(["b"], "a").code, "permission-denied");
  assert.equal(canDelete([], "a").ok, false);
  assert.equal(canDelete(undefined, "a").ok, false);
});

// 2026-11-29 점검 B4 · 법 점검 M8 — 빠지기(서버 leaveDog) · 회원 탈퇴 계획
const { canLeave, feedOwnerAfterLeave, accountPlan } = family;
test("빠지기 — 가족만, 관리자는 넘기기·혼자면 삭제로 안내", () => {
  assert.equal(canLeave(["a", "b"], "b").ok, true);
  assert.equal(canLeave(["a", "b"], "a").code, "failed-precondition");
  assert.equal(canLeave(["a"], "a").code, "failed-precondition");
  assert.equal(canLeave(["a"], "x").code, "not-found");
});
test("빠지는 사람이 자동 급여 주인이면 관리자에게 넘긴다", () => {
  assert.equal(feedOwnerAfterLeave(["a", "b", "c"], "b", "b"), "a");
  assert.equal(feedOwnerAfterLeave(["a", "b"], "b", "a"), null); // 남의 것은 그대로
  assert.equal(feedOwnerAfterLeave(["a", "b"], "b", undefined), null);
});
test("탈퇴 계획 — 혼자면 삭제 · 가족이면 빠지기 · 가족 있는 관리자면 막음", () => {
  const plan = accountPlan([
    { id: "solo", name: "혼자", members: ["me"] },
    { id: "fam", name: "가족개", members: ["x", "me"] },
    { id: "boss", name: "보리", members: ["me", "y"] },
    { id: "other", name: "남", members: ["z"] },
  ], "me");
  assert.deepEqual(plan, { remove: ["solo"], leave: ["fam"], blocked: ["보리"] });
  assert.deepEqual(accountPlan([], "me"), { remove: [], leave: [], blocked: [] }); // 강아지 0마리도 탈퇴된다
});
