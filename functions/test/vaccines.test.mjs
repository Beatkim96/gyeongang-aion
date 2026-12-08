// 예방접종 일정 계산 · 알림 고르기 — 순수 로직. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import shared from "../lib/shared/vaccines.js";
import server from "../lib/vaccines.js";

const { VACCINES, VACCINE_IDS, VACCINE_DISCLAIMER, findVaccine, isYmd, addDays, addMonths, daysBetween, birthDay, nextDue, dueVaccines, dueText } = shared;
const { noticesForDog, noticeId, vaccinePush, groupByDog, toDose, NOTICE_DAYS_BEFORE } = server;
// 판정·지시 문장 (스펙 6절) — 날짜 사실만 말해야 한다
const JUDGE = /꼭|반드시|하세요|주세요|위험|늦었|안전|괜찮|효과|좋아요|필수/;
const dhpp = findVaccine("dhpp");
const rabies = findVaccine("rabies");
const lepto = findVaccine("lepto");

test("고정 목록 — id 가 겹치지 않고, 출처·설명이 다 있고, 판정 문장이 없다", () => {
  assert.deepEqual(VACCINES.map((v) => v.id), [...VACCINE_IDS]);
  for (const v of VACCINES) {
    assert.ok(v.sources.length >= 1, v.id);
    for (const s of v.sources) assert.match(s.url, /^https:\/\//);
    assert.match(v.description, /예방을 위한 백신이에요/);
    for (const text of [v.description, v.scheduleText, v.adultText, v.note ?? ""]) assert.doesNotMatch(text, JUDGE, `${v.id}: ${text}`);
    assert.ok(v.firstWeeks > 0 && v.adultIntervalMonths > 0);
  }
  assert.equal(VACCINES.filter((v) => v.core).map((v) => v.id).join(","), "dhpp,rabies");
  // 날짜 계산은 출처가 확인된 핵심 백신만 (11/29 점검 H3)
  assert.equal(VACCINES.filter((v) => v.calcDates).map((v) => v.id).join(","), "dhpp,rabies");
  assert.equal(VACCINE_DISCLAIMER, "접종 일정은 병원마다 다를 수 있어요. 수의사와 정한 일정이 먼저예요");
});

test("날짜 — 없는 날 거르기 · 달 끝 맞추기 · 윤년", () => {
  assert.equal(isYmd("2026-02-29"), false);
  assert.equal(isYmd("2028-02-29"), true);
  assert.equal(isYmd("2026-13-01"), false);
  assert.equal(isYmd("2026-1-01"), false);
  assert.equal(isYmd(20260101), false);
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2028-02-29", 12), "2029-02-28");
  assert.equal(addMonths("2026-11-25", 36), "2029-11-25");
  assert.equal(daysBetween("2026-11-25", "2026-11-28"), 3);
  assert.equal(daysBetween("2026-11-28", "2026-11-25"), -3);
  assert.equal(birthDay("2026-08"), "2026-08-15"); // 달 가운데 (11/29 점검 B13)
  assert.equal(birthDay("2026-8"), null);
  assert.equal(birthDay(undefined), null);
});

test("종합백신 — 기초 접종 중이면 +3주, 16주 이후면 26주, 그 뒤엔 3년", () => {
  const birth = "2026-08"; // 2026-08-15 생으로 본다
  const today = "2026-10-01";
  // 기록 없음 + 1살 미만 → 출처에 적힌 첫 접종 주령이 되는 날 (6주)
  assert.deepEqual(nextDue(dhpp, birth, [], today), { due: "2026-09-26", basis: "first", last: null, doses: 0 });
  // 10주에 맞음 → 기초 접종 중, 3주 뒤
  const at10 = addDays("2026-08-15", 70);
  assert.equal(nextDue(dhpp, birth, [{ vaccineId: "dhpp", at: at10 }], today).due, addDays(at10, 21));
  assert.equal(nextDue(dhpp, birth, [{ vaccineId: "dhpp", at: at10 }], today).basis, "series");
  // 16주에 맞음 → 26주
  const at16 = addDays("2026-08-15", 112);
  const n16 = nextDue(dhpp, birth, [{ vaccineId: "dhpp", at: at10 }, { vaccineId: "dhpp", at: at16 }], today);
  assert.equal(n16.basis, "booster");
  assert.equal(n16.due, addDays("2026-08-15", 182));
  assert.equal(n16.doses, 2);
  // 26주에 맞음 → 3년 뒤
  const at26 = addDays("2026-08-15", 182);
  const n26 = nextDue(dhpp, birth, [{ vaccineId: "dhpp", at: at16 }, { vaccineId: "dhpp", at: at26 }], today);
  assert.deepEqual([n26.basis, n26.due], ["adult", addMonths(at26, 36)]);
  // 기록 순서가 뒤죽박죽이어도 마지막 날짜 기준
  assert.equal(nextDue(dhpp, birth, [{ vaccineId: "dhpp", at: at26 }, { vaccineId: "dhpp", at: at16 }], today).due, addMonths(at26, 36));
});

test("성견 · 생년월 모름 — 기록이 없으면 날짜를 만들지 않고, 있으면 성견 주기", () => {
  assert.deepEqual(nextDue(dhpp, "2020-03", [], "2026-11-25"), { due: null, basis: "none", last: null, doses: 0 });
  assert.equal(nextDue(dhpp, "", [], "2026-11-25").basis, "none");
  assert.equal(nextDue(rabies, "2020-03", [{ vaccineId: "rabies", at: "2026-04-10" }], "2026-11-25").due, "2027-04-10");
  // 생년월을 몰라도 기록이 있으면 성견 주기로
  assert.equal(nextDue(dhpp, null, [{ vaccineId: "dhpp", at: "2025-01-05" }], "2026-11-25").due, "2028-01-05");
  // 다른 백신 기록·날짜가 이상한 기록은 안 센다
  assert.equal(nextDue(rabies, "2020-03", [{ vaccineId: "dhpp", at: "2026-04-10" }, { vaccineId: "rabies", at: "2026-02-30" }], "2026-11-25").basis, "none");
});

test("광견병 — 3개월 전에 맞아도 1년 뒤 (서울시 안내 「12개월 경과 때 2차」)", () => {
  assert.equal(nextDue(rabies, "2026-06", [{ vaccineId: "rabies", at: "2026-08-20" }], "2026-11-25").due, "2027-08-20");
});

test("선택 백신 — 날짜를 만들지 않는다. 기록이 있어도 병원이 정한 날만 (11/29 점검 H3)", () => {
  const puppy = "2026-10"; // 1살 미만 · 기록 없음 → 예전엔 「첫 접종 권장 시기」 날짜가 나왔다
  for (const id of ["lepto", "kennel", "influenza", "corona"]) {
    const v = findVaccine(id);
    assert.deepEqual(nextDue(v, puppy, [], "2026-11-25"), { due: null, basis: "askVet", last: null, doses: 0 }, id);
    // 기록이 있어도 간격 · 주기로 계산하지 않는다
    assert.deepEqual(nextDue(v, "2020-01", [{ vaccineId: id, at: "2026-03-01" }], "2026-11-25"), { due: null, basis: "askVet", last: "2026-03-01", doses: 1 }, id);
    // 병원이 정한 날을 적었으면 그 날
    assert.deepEqual(nextDue(v, "2020-01", [{ vaccineId: id, at: "2026-03-01", nextDue: "2026-12-01" }], "2026-11-25"), { due: "2026-12-01", basis: "override", last: "2026-03-01", doses: 1 }, id);
  }
  // 렙토 8주(미확인 값)로 날짜가 나오지 않는다
  assert.equal(nextDue(lepto, "2026-06", [{ vaccineId: "lepto", at: "2026-08-01" }], "2026-08-02").due, null);
});

test("병원 날짜(nextDue) — 마지막 기록에 있으면 그게 먼저, 예전 기록의 날짜는 무시", () => {
  const recs = [{ vaccineId: "rabies", at: "2025-04-10", nextDue: "2025-12-01" }, { vaccineId: "rabies", at: "2026-04-10" }];
  assert.equal(nextDue(rabies, "2020-03", recs, "2026-11-25").due, "2027-04-10");
  const over = [{ vaccineId: "rabies", at: "2026-04-10", nextDue: "2026-12-01" }];
  assert.deepEqual([nextDue(rabies, "2020-03", over, "2026-11-25").basis, nextDue(rabies, "2020-03", over, "2026-11-25").due], ["override", "2026-12-01"]);
  // 이상한 날짜는 무시하고 계산
  assert.equal(nextDue(rabies, "2020-03", [{ vaccineId: "rabies", at: "2026-04-10", nextDue: "언젠가" }], "2026-11-25").basis, "adult");
});

test("dueVaccines — 14일 안이거나 지난 것만, 기록 없는 첫 접종 · 병원 날짜 없는 선택 백신은 빼고, 가까운 순", () => {
  const today = "2026-11-25";
  const recs = [
    { vaccineId: "rabies", at: "2025-12-05" },   // 2026-12-05 → 10일 남음
    { vaccineId: "kennel", at: "2025-11-20", nextDue: "2026-11-20" }, // 병원 날짜 → 5일 지남
    { vaccineId: "influenza", at: "2025-11-20" }, // 병원 날짜 없음 → 계산 안 함 (예전엔 매년으로 5일 지남)
    { vaccineId: "dhpp", at: "2025-11-20" },     // 2028 → 멀다
  ];
  const list = dueVaccines("2020-03", recs, today);
  assert.deepEqual(list.map((d) => [d.vaccineId, d.daysLeft]), [["kennel", -5], ["rabies", 10]]);
  // 어린 강아지라도 기록이 없으면 홈·알림에 안 뜬다
  assert.deepEqual(dueVaccines("2026-10", [], today), []);
});

test("dueText — 날짜 사실만", () => {
  assert.equal(dueText("종합백신", 3), "종합백신 추가 접종 예정일이 3일 남았어요");
  assert.equal(dueText("광견병", 0), "광견병 추가 접종 예정일이 오늘이에요");
  assert.equal(dueText("켄넬코프", -2), "켄넬코프 추가 접종 예정일에서 2일 지났어요");
  for (const n of [3, 0, -2]) assert.doesNotMatch(dueText("종합백신", n), JUDGE);
});

test("알림 고르기 — 3일 전 묶음(1~3일 남음) · 당일, 지난 것·4일 이상은 안 보낸다 (11/29 B16 놓친 날 따라잡기)", () => {
  assert.deepEqual([...NOTICE_DAYS_BEFORE], [3, 0]);
  const dog = { dogId: "d1", birthYm: "2020-03" };
  const at = (due) => addMonths(due, -12); // 광견병 1년 주기 → 예정일 역산
  for (const [due, expect] of [["2026-11-28", 1], ["2026-11-25", 1], ["2026-11-27", 1], ["2026-11-26", 1], ["2026-11-29", 0], ["2026-11-24", 0], ["2026-12-09", 0]]) {
    const got = noticesForDog(dog, [{ vaccineId: "rabies", at: at(due) }], "2026-11-25");
    assert.equal(got.length, expect, due);
  }
  const [n] = noticesForDog(dog, [{ vaccineId: "rabies", at: "2025-11-28" }], "2026-11-25");
  assert.deepEqual(n, { dogId: "d1", vaccineId: "rabies", name: "광견병", due: "2026-11-28", daysLeft: 3 });
  assert.equal(noticeId(n), "d1_rabies_2026-11-28_d3");
  // 3일 전에 못 보냈으면 2일 전에 같은 묶음으로 — 이미 보냈으면 같은 id 라 건너뛴다
  assert.equal(noticeId({ ...n, daysLeft: 2 }), "d1_rabies_2026-11-28_d3");
  assert.equal(noticeId({ ...n, daysLeft: 0 }), "d1_rabies_2026-11-28_d0");
  // 선택 백신은 병원 날짜가 없으면 알림이 안 간다 (11/29 H3)
  assert.equal(noticesForDog(dog, [{ vaccineId: "kennel", at: "2025-11-28" }], "2026-11-25").length, 0);
  assert.equal(noticesForDog(dog, [{ vaccineId: "kennel", at: "2025-11-01", nextDue: "2026-11-28" }], "2026-11-25").length, 1);
  // 생년월이 이상해도 기록이 있으면 계산된다
  assert.equal(noticesForDog({ dogId: "d1", birthYm: 42 }, [{ vaccineId: "rabies", at: "2025-11-25" }], "2026-11-25").length, 1);
});

test("알림 문구 — 「{개} · 광견병 추가 접종 예정일이 3일 남았어요」, 누르면 그 개의 예방접종", () => {
  const p = vaccinePush({ dogId: "dog 1", dogName: "보리", name: "광견병", daysLeft: 3 });
  assert.deepEqual(p, { title: "견강하게", body: "보리 · 광견병 추가 접종 예정일이 3일 남았어요", link: "/dogs/dog%201/vaccines" });
  assert.doesNotMatch(p.body, JUDGE);
});

test("groupByDog · toDose — 경로로 강아지를 묶고, 이상한 문서는 버린다", () => {
  const m = groupByDog([
    { path: "dogs/a/vaccines/1", data: { vaccineId: "rabies", at: "2026-01-01", by: "u" } },
    { path: "dogs/a/vaccines/2", data: { vaccineId: "dhpp", at: "2026-02-01", nextDue: "2026-03-01" } },
    { path: "dogs/b/vaccines/3", data: { vaccineId: "모름", at: "2026-01-01" } },
    { path: "dogs/b/vaccines/4", data: { vaccineId: "dhpp", at: 20260101 } },
    { path: "other/b/vaccines/5", data: { vaccineId: "dhpp", at: "2026-01-01" } },
  ]);
  assert.deepEqual([...m.keys()], ["a"]);
  assert.deepEqual(m.get("a"), [{ vaccineId: "rabies", at: "2026-01-01", nextDue: null }, { vaccineId: "dhpp", at: "2026-02-01", nextDue: "2026-03-01" }]);
  assert.equal(toDose(null), null);
});
