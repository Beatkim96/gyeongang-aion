// 제품 미리 등록 — 데이터 파일 형식 검사 · foods 문서 모양. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import of from "../lib/officialFoods.js";
import nutrition from "../lib/shared/nutrition.js";

const { checkRow, planRows, toFoodDoc, officialDocId } = of;
const HERE = dirname(fileURLToPath(import.meta.url));

const row = (over = {}) => ({
  productName: "시험 사료 어덜트", brand: "시험", kind: "feed", prescription: false,
  crudeProtein: 26, crudeFat: 14, crudeFiber: 4, crudeAsh: 8, moisture: 10, kcalPerKg: 3650, gramsPerPiece: null,
  sourceUrl: "https://maker.example.com/p/1", sourceCheckedAt: "2026-10-28",
  quotes: { crudeProtein: "조단백 26%", crudeFat: "조지방 14%", crudeFiber: "조섬유 4%", crudeAsh: "조회분 8%", moisture: "수분 10%", kcalPerKg: "3,650kcal/kg" },
  status: "checked2", note: "", ...over,
});

test("checked2 인 줄만 넣는다 — draft · checked1 · needsHuman 은 「검수 전」", () => {
  const plan = planRows([row(), row({ productName: "가", status: "draft" }), row({ productName: "나", status: "checked1" }), row({ productName: "다", status: "needsHuman" })]);
  assert.equal(plan.insert.length, 1);
  assert.deepEqual(plan.notReady.map((n) => n.status), ["draft", "checked1", "needsHuman"]);
  assert.equal(plan.skipped.length, 0);
});

test("저장 모양 — official_<nameKey> · createdBy official · toxic false · 출처 칸 · DB 에 quotes/status/note 없음", () => {
  const d = toFoodDoc(row({ prescription: true }));
  assert.equal(d.id, "official_시험사료어덜트");
  assert.equal(officialDocId("시험 사료 어덜트"), d.id);
  assert.equal(d.data.nameKey, "시험사료어덜트");
  // 낱말 검색용 (2026-11-25) — 중간 낱말 「어덜트」로도 찾힌다
  assert.ok(d.data.nameTokens.includes("어덜트"));
  assert.ok(d.data.nameTokens.includes("사료"));
  assert.equal(d.data.createdBy, "official");
  assert.equal(d.data.toxic, false);
  assert.equal(d.data.prescription, true);
  assert.equal(d.data.sourceUrl, "https://maker.example.com/p/1");
  assert.equal(d.data.sourceCheckedAt, "2026-10-28");
  assert.equal(d.data.kcalPerKg, 3650);
  assert.equal("kcalEstimated" in d.data, false);
  for (const k of ["quotes", "status", "note", "gramsPerPiece"]) assert.equal(k in d.data, false, k);
});

test("공식 열량이 없으면 kcalEstimated 를 NRC 4단계식으로 — 성분이 모자라면 비운다", () => {
  const r = row({ kcalPerKg: null, quotes: { ...row().quotes, kcalPerKg: undefined } });
  const d = toFoodDoc(r);
  assert.equal(d.data.kcalPerKg, null);
  assert.equal(d.data.kcalEstimated, nutrition.estimateKcalPerKg(r));
  const partial = toFoodDoc(row({ kcalPerKg: null, moisture: null }));
  assert.equal("kcalEstimated" in partial.data, false);
  assert.equal("moisture" in partial.data, false); // 없는 칸은 넣지 않는다
});

test("간식 1개 무게는 공식 표기가 있을 때만", () => {
  const d = toFoodDoc(row({ kind: "treat", gramsPerPiece: 4.5, quotes: { ...row().quotes, gramsPerPiece: "1개 4.5g" } }));
  assert.equal(d.data.gramsPerPiece, 4.5);
});

test("형식 오류는 건너뛰고 이유를 남긴다 — 범위는 validFood 와 같게", () => {
  const bad = [
    [{ crudeProtein: 101 }, "crudeProtein"],
    [{ crudeFat: -1 }, "crudeFat"],
    [{ kcalPerKg: 0 }, "kcalPerKg"],
    [{ kcalPerKg: 9001 }, "kcalPerKg"],
    [{ gramsPerPiece: 0.05 }, "gramsPerPiece"],
    [{ gramsPerPiece: 501 }, "gramsPerPiece"],
    [{ crudeProtein: "26" }, "crudeProtein"],
    [{ sourceUrl: "http://maker.example.com" }, "sourceUrl"],
    [{ sourceUrl: "javascript:alert(1)" }, "sourceUrl"],
    [{ sourceCheckedAt: "2026-13-01" }, "sourceCheckedAt"],
    [{ kind: "human" }, "kind"],
    [{ prescription: "no" }, "prescription"],
    [{ productName: "" }, "productName"],
    [{ productName: "x".repeat(101) }, "productName"],
    [{ productName: "!!!" }, "productName"],
    [{ brand: "" }, "brand"],
    [{ quotes: { ...row().quotes, crudeProtein: "" } }, "quotes.crudeProtein"],
    [{ note: undefined }, "note"],
  ];
  for (const [over, field] of bad) {
    const reasons = checkRow(row(over));
    assert.ok(reasons.some((r) => r.startsWith(field)), `${JSON.stringify(over)} → ${reasons}`);
    assert.equal(planRows([row(over)]).skipped.length, 1);
  }
  const { crudeAsh, ...missing } = row();
  assert.ok(checkRow(missing).some((r) => r.startsWith("crudeAsh")));
  assert.deepEqual(checkRow(row()), []);
  assert.deepEqual(checkRow(row({ crudeProtein: null, quotes: {} , crudeFat: null, crudeFiber: null, crudeAsh: null, moisture: null, kcalPerKg: null })), []);
});

test("같은 nameKey 가 두 줄이면 뒤의 줄은 건너뛴다", () => {
  const plan = planRows([row(), row({ productName: "시험-사료 어덜트!" })]);
  assert.equal(plan.insert.length, 1);
  assert.equal(plan.skipped.length, 1);
});

test("저장소의 데이터 파일 — 배열이고, checked2 로 올린 줄은 모두 형식 검사를 통과한다", () => {
  const rows = JSON.parse(readFileSync(join(HERE, "..", "data", "official_foods.json"), "utf8"));
  assert.ok(Array.isArray(rows));
  const plan = planRows(rows);
  assert.equal(plan.skipped.length, 0, JSON.stringify(plan.skipped));
  assert.equal(plan.insert.length, rows.filter((x) => x.status === "checked2").length);
  // 예시 줄 형식 자체는 맞아야 한다 (다른 작업자가 보고 따라 쓴다)
  for (const r of rows.filter((x) => x.status === "draft")) assert.deepEqual(checkRow(r), []);
});

test("공식 열량이 다른 단위로만 있으면 원문(quotes.kcal)을 kcal/kg 로 환산 — 「42.9kcal/30g」 → 1430", () => {
  const d = toFoodDoc(row({ kcalPerKg: null, quotes: { ...row().quotes, kcalPerKg: undefined, kcal: "42.9kcal/30g" } }));
  assert.equal(d.data.kcalPerKg, 1430);
  assert.equal("kcalEstimated" in d.data, false);
  // 환산이 안 되는 표기면 null 이고 추정으로 넘어간다
  const e = toFoodDoc(row({ kcalPerKg: null, quotes: { ...row().quotes, kcal: "칼로리 표기 참조" } }));
  assert.equal(e.data.kcalPerKg, null);
  assert.equal(typeof e.data.kcalEstimated, "number");
});
