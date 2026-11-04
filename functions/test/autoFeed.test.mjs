// dailyFeed 자동 기록 — 순수 로직. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import af from "../lib/autoFeed.js";

const { dueSlots, autoRecordId, seoulDayHour } = af;
const feed = (over = {}) => ({ foodId: "f1", amountG: 80, times: ["morning", "evening"], morningHour: 8, eveningHour: 19, setBy: "uid-me", ...over });

test("dueSlots — 그 시각에 해당하는 끼니만. 아침만 설정했으면 저녁 시각엔 0개", () => {
  assert.deepEqual(dueSlots(feed(), 8), ["morning"]);
  assert.deepEqual(dueSlots(feed(), 19), ["evening"]);
  assert.deepEqual(dueSlots(feed(), 12), []);
  assert.deepEqual(dueSlots(feed({ times: ["morning"] }), 19), []);
  assert.deepEqual(dueSlots(feed({ morningHour: 7, eveningHour: 7 }), 7), ["morning", "evening"]); // 같은 시각이면 둘 다
});

test("autoRecordId — 날짜+끼니로 고정 (하루 한 끼니 한 번)", () => {
  assert.equal(autoRecordId("2026-10-05", "morning"), "auto_2026-10-05_morning");
});

test("seoulDayHour — UTC 23:30 은 서울 다음날 08시", () => {
  assert.deepEqual(seoulDayHour(new Date("2026-10-04T23:30:00Z")), { day: "2026-10-05", hour: 8 });
  assert.deepEqual(seoulDayHour(new Date("2026-10-05T10:05:00Z")), { day: "2026-10-05", hour: 19 });
  assert.deepEqual(seoulDayHour(new Date("2026-10-05T15:00:00Z")), { day: "2026-10-06", hour: 0 }); // 자정이 "24" 로 오는 런타임 대비
});
