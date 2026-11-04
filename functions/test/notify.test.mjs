// 가족 알림 문구·받는 사람 — 순수 로직. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import n from "../lib/notify.js";

const { recordPush, walkPush, shouldNotifyRecord, recipients, isDeadTokenError, amountText } = n;
const JUDGE = /좋아요|많이|적게|살쪘|비만|추천|안전|괜찮아요|주세요|부족/;
const base = { dogId: "dog 1", dogName: "보리", byName: "진기" };

test("사료 — 「{개} · {이름}님이 {제품} 80 g 줬어요」, 누르면 그 개의 오늘", () => {
  const p = recordPush({ ...base, productName: "로얄캐닌 미니", kind: "feed", amountG: 80 });
  assert.equal(p.body, "보리 · 진기님이 로얄캐닌 미니 80 g 줬어요");
  assert.equal(p.title, "견강하게");
  assert.equal(p.link, "/today?dog=dog%201");
  assert.doesNotMatch(p.body, JUDGE);
});

test("간식 개 단위 — 「3개 (15 g)」", () => {
  const p = recordPush({ ...base, productName: "져키", kind: "treat", amountG: 15, pieces: 3 });
  assert.equal(p.body, "보리 · 진기님이 져키 3개 (15 g) 줬어요");
  assert.equal(amountText(12.300000000000001), "12.3 g");
  assert.equal(amountText(7.5, 1.5), "1.5개 (7.5 g)");
});

test("사람 음식 — 독성이면 「⚠ 독성」, 주의면 「⚠ 주의」, 목록 밖이면 표시 없음 (판정 문장 없음)", () => {
  const toxic = recordPush({ ...base, productName: "포도", kind: "human", amountG: 10 });
  assert.equal(toxic.body, "⚠ 독성 보리 · 진기님이 포도 10 g 줬어요");
  const caution = recordPush({ ...base, productName: "닭뼈", kind: "human", amountG: 20 });
  assert.equal(caution.body, "⚠ 주의 보리 · 진기님이 닭뼈 20 g 줬어요");
  const plain = recordPush({ ...base, productName: "삶은 고구마", kind: "human", amountG: 30 });
  assert.equal(plain.body, "보리 · 진기님이 삶은 고구마 30 g 줬어요");
  for (const p of [toxic, caution, plain]) assert.doesNotMatch(p.body, JUDGE);
  // 사료 이름에 「포도」가 있어도 사료면 표시 안 함 (위험 식품 목록은 사람 음식에만)
  assert.equal(recordPush({ ...base, productName: "포도 사료", kind: "feed", amountG: 50 }).body, "보리 · 진기님이 포도 사료 50 g 줬어요");
  // 제품 문서가 없으면 kind null → 표시 없음
  assert.equal(recordPush({ ...base, productName: "알 수 없는 제품", kind: null, amountG: 5 }).body, "보리 · 진기님이 알 수 없는 제품 5 g 줬어요");
});

test("산책 — 「{개} · {이름}님이 산책 30분」", () => {
  const p = walkPush({ ...base, minutes: 30 });
  assert.equal(p.body, "보리 · 진기님이 산책 30분");
  assert.equal(p.link, "/today?dog=dog%201");
  assert.doesNotMatch(p.body, JUDGE);
});

test("자동 기록·취소 표시된 기록은 안 보낸다", () => {
  assert.equal(shouldNotifyRecord({}), true);
  assert.equal(shouldNotifyRecord({ auto: false }), true);
  assert.equal(shouldNotifyRecord({ auto: true }), false);
  assert.equal(shouldNotifyRecord({ cancelled: true }), false);
});

test("받는 사람 — 기록한 본인은 빼고, 중복·이상한 값도 뺀다", () => {
  assert.deepEqual(recipients(["a", "b", "c"], "b"), ["a", "c"]);
  assert.deepEqual(recipients(["a"], "a"), []); // 혼자 키우면 아무에게도 안 간다
  assert.deepEqual(recipients(["a", "a", "", null, 3, "b"], "x"), ["a", "b"]);
  assert.deepEqual(recipients(undefined, "a"), []);
});

test("등록 안 됨·만료 토큰만 지운다 (일시 오류는 안 지움)", () => {
  assert.equal(isDeadTokenError("messaging/registration-token-not-registered"), true);
  assert.equal(isDeadTokenError("messaging/invalid-registration-token"), true);
  assert.equal(isDeadTokenError("messaging/internal-error"), false);
  assert.equal(isDeadTokenError("messaging/server-unavailable"), false);
  assert.equal(isDeadTokenError(undefined), false);
});
