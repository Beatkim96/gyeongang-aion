// 2026-11-29 보안 점검 수정 — 순수 함수 시험 (에뮬레이터 필요 없음). 실행: npm test
// 규칙 쪽은 rules.test.mjs · storage.rules.test.mjs 의 「2026-11-29」 시험들
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import family from "../lib/family.js";
import budget from "../lib/globalBudget.js";
import label from "../lib/label.js";
import vetDocs from "../lib/vetDocs.js";

const { joinTryCheck, hourKey, JOIN_TRIES_PER_DAY, JOIN_TRIES_PER_HOUR, JOIN_FAILED_MESSAGE } = family;
const { globalBudgetOk, globalUsagePath, GLOBAL_DAILY_AI_CALLS, GLOBAL_DAILY_AI_COST_KRW, GLOBAL_AI_LIMITS_BY_DAY, globalLimits, labelReadsLimit } = budget;
const { isUnbilledFailure, imageMime } = label;
const { pdfPageCount, VETDOC_MAX_PDF_PAGES } = vetDocs;
// label.js(CommonJS)가 require 로 받은 것과 같은 SDK 클래스 — ESM import 는 다른 사본이라 instanceof 가 안 맞는다
const sdk = createRequire(import.meta.url)("@anthropic-ai/sdk");
const Anthropic = sdk.default ?? sdk;

test("H1 초대 코드 시도 — 처음엔 된다, 한 시간 5번 · 하루 10번에서 막힌다", () => {
  assert.equal(JOIN_TRIES_PER_HOUR, 5);
  assert.equal(JOIN_TRIES_PER_DAY, 10);
  assert.equal(joinTryCheck(undefined, 3).ok, true); // 오늘 문서가 아직 없음 (0번)
  assert.equal(joinTryCheck({}, 3).ok, true);
  assert.equal(joinTryCheck({ joinTries: 4, joinTriesByHour: { "03": 4 } }, 3).ok, true); // 경계 바로 아래
  const hour = joinTryCheck({ joinTries: 5, joinTriesByHour: { "03": 5 } }, 3);
  assert.equal(hour.ok, false);
  assert.equal(hour.ok === false && hour.scope, "hour");
  // 다른 시간대 칸은 따로 — 4시가 되면 다시 된다 (하루 합이 10 아래일 때)
  assert.equal(joinTryCheck({ joinTries: 5, joinTriesByHour: { "03": 5 } }, 4).ok, true);
  const day = joinTryCheck({ joinTries: 10, joinTriesByHour: { "03": 5, "04": 5 } }, 5);
  assert.equal(day.ok === false && day.scope, "day");
  // 이상한 값(글자·NaN)은 0 으로 — 서버만 쓰는 칸이지만 깨진 값 때문에 영원히 막히지 않게
  assert.equal(joinTryCheck({ joinTries: "x", joinTriesByHour: { "03": NaN } }, 3).ok, true);
  assert.equal(hourKey(0), "00");
  assert.equal(hourKey(23), "23");
});

test("H1 틀렸을 때 문구 — 「없음」·「겹침」을 가르는 말이 없다", () => {
  assert.doesNotMatch(JOIN_FAILED_MESSAGE, /겹|없어요/);
});

test("M3 전체 하루 예산 — 횟수·금액 둘 다 아래일 때만", () => {
  assert.equal(globalUsagePath("2026-11-29"), "usage/_global/days/2026-11-29");
  assert.ok(GLOBAL_DAILY_AI_COST_KRW * 30 < 67_500, "하루 상한 × 30 이 Anthropic 월 한도($50 ≈ 67,500원)보다 작아야 한다");
  const day = "2026-12-17";
  assert.equal(globalBudgetOk(undefined, day), true);
  assert.equal(globalBudgetOk({ aiCalls: GLOBAL_DAILY_AI_CALLS - 1, aiCostKrw: GLOBAL_DAILY_AI_COST_KRW - 1 }, day), true);
  assert.equal(globalBudgetOk({ aiCalls: GLOBAL_DAILY_AI_CALLS, aiCostKrw: 0 }, day), false);
  assert.equal(globalBudgetOk({ aiCalls: 0, aiCostKrw: GLOBAL_DAILY_AI_COST_KRW }, day), false);
  assert.equal(globalBudgetOk({ aiCalls: "많음" }, day), true); // 서버만 쓰는 칸 — 깨진 값은 0 취급
});

test("본선 날만 한 사람 성분표 60장 — 전날·다음 날 20장, 제한이 없으면 그대로 없음", () => {
  assert.equal(labelReadsLimit("2026-12-17", 20), 20);
  assert.equal(labelReadsLimit("2026-12-18", 20), 60);
  assert.equal(labelReadsLimit("2026-12-19", 20), 20);
  assert.equal(labelReadsLimit("2026-12-18", null), null);
});

test("M3 본선 날(12/18)만 상한을 올린다 — 전날·다음 날은 평소대로, 그 달을 다 써도 월 한도 안", () => {
  const used = { aiCalls: 1399, aiCostKrw: 6999 };
  assert.equal(globalBudgetOk(used, "2026-12-18"), true);
  assert.equal(globalBudgetOk({ aiCalls: 1400, aiCostKrw: 0 }, "2026-12-18"), false);
  assert.equal(globalBudgetOk({ aiCalls: 0, aiCostKrw: 7000 }, "2026-12-18"), false);
  assert.equal(globalBudgetOk(used, "2026-12-17"), false);
  assert.equal(globalBudgetOk(used, "2026-12-19"), false);
  for (const month of new Set(Object.keys(GLOBAL_AI_LIMITS_BY_DAY).map((d) => d.slice(0, 7)))) {
    const [y, m] = month.split("-").map(Number);
    let total = 0;
    for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) total += globalLimits(`${month}-${String(d).padStart(2, "0")}`).costKrw;
    assert.ok(total < 67_500, `${month} 최악의 합 ${total}원`);
  }
});

test("L2 환불 — 몰림·키·과부하만 돌려주고, 400·413·연결 끊김은 안 돌려준다", () => {
  const api = (status) => new Anthropic.APIError(status, undefined, "x", undefined);
  assert.equal(isUnbilledFailure(api(429)), true);
  assert.equal(isUnbilledFailure(api(401)), true);
  assert.equal(isUnbilledFailure(api(403)), true);
  assert.equal(isUnbilledFailure(api(500)), true);
  assert.equal(isUnbilledFailure(api(529)), true);
  assert.equal(isUnbilledFailure(api(400)), false); // 깨진 사진 → 400 → 환불 → 무한 반복하던 길
  assert.equal(isUnbilledFailure(api(413)), false);
  assert.equal(isUnbilledFailure(new Anthropic.APIConnectionError({ message: "끊김" })), false);
  assert.equal(isUnbilledFailure(new Error("refusal")), false);
});

test("L2 사진 열림 확인 — 깨진 base64 는 null, 진짜 형식으로 돌려준다", async () => {
  const png = (await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).png().toBuffer()).toString("base64");
  const jpg = (await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } }).jpeg().toBuffer()).toString("base64");
  assert.equal(await imageMime(png), "image/png");
  assert.equal(await imageMime(jpg), "image/jpeg");
  assert.equal(await imageMime("깨진글자"), null);
  assert.equal(await imageMime(Buffer.from("not an image at all").toString("base64")), null);
  assert.equal(await imageMime(""), null);
});

test("M3 PDF 쪽수 — 서버가 직접 센다, 못 열면 null", async () => {
  assert.equal(VETDOC_MAX_PDF_PAGES, 5);
  const make = async (n) => { const d = await PDFDocument.create(); for (let i = 0; i < n; i++) d.addPage(); return Buffer.from(await d.save()).toString("base64"); };
  assert.equal(await pdfPageCount(await make(1)), 1);
  assert.equal(await pdfPageCount(await make(VETDOC_MAX_PDF_PAGES)), VETDOC_MAX_PDF_PAGES);
  assert.equal(await pdfPageCount(await make(VETDOC_MAX_PDF_PAGES + 1)), VETDOC_MAX_PDF_PAGES + 1);
  // 압축된 객체 묶음(object stream)으로 저장해도 같은 숫자 — 글자 찾기(/Type /Page)로 세면 여기서 틀린다
  const d = await PDFDocument.create(); for (let i = 0; i < 7; i++) d.addPage();
  assert.equal(await pdfPageCount(Buffer.from(await d.save({ useObjectStreams: true })).toString("base64")), 7);
  assert.equal(await pdfPageCount(Buffer.from("%PDF-1.4 깨진 파일").toString("base64")), null);
});
