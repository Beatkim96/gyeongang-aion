// 재방문 계산 — 「첫날 기록한 사람이 1·3·7일 뒤에도 기록했나」. 날짜는 서울 기준.
import { test } from "node:test";
import assert from "node:assert/strict";
import retention from "../lib/shared/retention.js";
const { dayKst, returnTable, activeByDay } = retention;

const kst = (s) => new Date(`${s}+09:00`); // "2026-10-12T23:59:00" 을 서울 시각으로

test("날짜 — 서울 자정이 경계다 (UTC 로 자르면 밤 9시 이후 기록이 다음 날로 넘어간다)", () => {
  assert.equal(dayKst(kst("2026-10-12T23:59:00")), "2026-10-12");
  assert.equal(dayKst(kst("2026-10-13T00:00:00")), "2026-10-13");
  assert.equal(dayKst(new Date("2026-10-12T15:30:00Z")), "2026-10-13"); // UTC 15:30 = 서울 00:30
});

test("재방문 — 첫날 묶음마다 1·3·7일 뒤 다시 기록한 사람 수", () => {
  const ev = [
    { uid: "a", at: kst("2026-10-12T09:00:00") }, { uid: "a", at: kst("2026-10-12T19:00:00") }, // 같은 날 두 번 = 한 번
    { uid: "a", at: kst("2026-10-13T08:00:00") },                                             // 1일 뒤
    { uid: "a", at: kst("2026-10-19T08:00:00") },                                             // 7일 뒤
    { uid: "b", at: kst("2026-10-12T23:59:00") },                                             // 자정 직전 — 12일 묶음
    { uid: "b", at: kst("2026-10-15T00:01:00") },                                             // 3일 뒤
    { uid: "c", at: kst("2026-10-13T00:00:00") },                                             // 자정 정각 — 13일 묶음, 다시 안 옴
  ];
  const t = returnTable(ev, kst("2026-10-25T12:00:00"));
  assert.deepEqual(t, [
    { firstDay: "2026-10-12", users: 2, back: { d1: 1, d3: 1, d7: 1 }, due: { d1: true, d3: true, d7: true } },
    { firstDay: "2026-10-13", users: 1, back: { d1: 0, d3: 0, d7: 0 }, due: { d1: true, d3: true, d7: true } },
  ]);
});

test("재방문 — 아직 그날이 안 왔으면 due 가 false (0명을 「안 돌아옴」으로 읽지 않게)", () => {
  const t = returnTable([{ uid: "a", at: kst("2026-10-12T09:00:00") }], kst("2026-10-14T12:00:00"));
  assert.deepEqual(t[0].due, { d1: true, d3: false, d7: false });
});

test("재방문 — 기록이 없으면 빈 표", () => {
  assert.deepEqual(returnTable([], kst("2026-10-14T12:00:00")), []);
  assert.deepEqual(activeByDay([]), []);
});

test("날짜별 기록한 사람 수 — 한 사람이 하루 여러 번이어도 한 명", () => {
  const ev = [{ uid: "a", at: kst("2026-10-12T09:00:00") }, { uid: "a", at: kst("2026-10-12T19:00:00") }, { uid: "b", at: kst("2026-10-12T10:00:00") }, { uid: "a", at: kst("2026-10-13T09:00:00") }];
  assert.deepEqual(activeByDay(ev), [{ day: "2026-10-12", users: 2 }, { day: "2026-10-13", users: 1 }]);
});
