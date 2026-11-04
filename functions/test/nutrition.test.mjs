// 계산 공식 검증 — 극단값(0·경계·끝) 위주. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import nutrition from "../lib/shared/nutrition.js";
import toxic from "../lib/shared/toxicFoods.js";

const { estimateCarbPercent, estimateKcalPerKg, restingKcal, dailyKcalDetail, lifeStage, ageMonths, gramsPerDay } = nutrition;
const { findToxic } = toxic;

// 2026-10-30 기능 4차: 수정 Atwater(3.5·8.5·3.5) → NRC 4단계식 (국내 영양표준 2024 표 2-2~2-4). 아래 손계산은 전부 그 식으로 다시 했다.
test("kcal 추정 — 국내 표준 조사 문서(2-5절·6절)의 사료 A 예시: 수10 단26 지15 섬4 회8 → 3610", () => {
  // NFE 37 · 총에너지 5.7×26 + 9.4×15 + 4.1×(37+4) = 148.2 + 141 + 168.1 = 457.3
  // 건물 섬유 4 ÷ 90 × 100 = 4.444 · 소화율 91.2 − 1.43×4.444 = 84.844 · 가소화 457.3 × 0.84844 = 387.99
  // 대사 387.99 − 1.04×26 = 360.95 kcal/100g → 3609.5 → 3610 (조사 문서는 중간값을 반올림해 360.9 로 적었다)
  assert.equal(estimateKcalPerKg({ crudeProtein: 26, crudeFat: 15, crudeFiber: 4, crudeAsh: 8, moisture: 10 }), 3610);
});

test("kcal 추정 — 목업 라벨 (파이썬 실험과 같은 값): 단26 지15 섬4.5 회8 수10 → 3573 (예전 Atwater 3463)", () => {
  // NFE 36.5 · 총 148.2 + 141 + 4.1×41 = 457.3 · 건물 섬유 4.5/90×100 = 5 · 소화율 91.2 − 7.15 = 84.05
  // 가소화 457.3 × 0.8405 = 384.36 · 대사 384.36 − 27.04 = 357.32 → 3573
  assert.equal(estimateKcalPerKg({ crudeProtein: 26, crudeFat: 15, crudeFiber: 4.5, crudeAsh: 8, moisture: 10 }), 3573);
});

test("탄수 추정 — 팀 예시 (수12 단24 지13 섬6 회9 → 36)", () => {
  assert.equal(estimateCarbPercent({ crudeProtein: 24, crudeFat: 13, crudeFiber: 6, crudeAsh: 9, moisture: 12 }), 36);
  assert.equal(estimateCarbPercent({ crudeProtein: 21.5, crudeFat: 13, crudeFiber: 3, crudeAsh: 5.5, moisture: 10 }), 47);
  assert.equal(estimateCarbPercent({ crudeProtein: 24 }), null);
});

test("kcal 추정 — 팀 예시 (수12 단24 지13 섬6 회9): 3263 (예전 Atwater 3205 · 4-9-4 는 3570)", () => {
  // NFE 36 · 총 136.8 + 122.2 + 4.1×42 = 431.2 · 건물 섬유 6/88×100 = 6.818 · 소화율 91.2 − 9.75 = 81.45
  // 가소화 431.2 × 0.8145 = 351.21 · 대사 351.21 − 24.96 = 326.25 → 3263
  assert.equal(estimateKcalPerKg({ crudeProtein: 24, crudeFat: 13, crudeFiber: 6, crudeAsh: 9, moisture: 12 }), 3263);
});

test("kcal 추정 — 습식 (e2e 시저 캔): 수88 단6 지2.5 섬0.4 회3 → 454 (예전 426)", () => {
  // NFE 0.1 · 총 34.2 + 23.5 + 4.1×0.5 = 59.75 · 건물 섬유 0.4/12×100 = 3.333 · 소화율 91.2 − 4.767 = 86.433
  // 가소화 59.75 × 0.86433 = 51.64 · 대사 51.64 − 6.24 = 45.40 → 454
  assert.equal(estimateKcalPerKg({ crudeProtein: 6, crudeFat: 2.5, crudeFiber: 0.4, crudeAsh: 3, moisture: 88 }), 454);
});

test("kcal 추정 — 수분 100% 처럼 건물이 없거나 결과가 1~9000 밖이면 null", () => {
  assert.equal(estimateKcalPerKg({ crudeProtein: 0, crudeFat: 0, crudeFiber: 0, crudeAsh: 0, moisture: 100 }), null);
  // 단백만 높고 나머지 0 이면 소화율은 91.2% 그대로 — 100% 단백: 570 × 0.912 − 104 = 415.8 → 4158 (범위 안)
  assert.equal(estimateKcalPerKg({ crudeProtein: 100, crudeFat: 0, crudeFiber: 0, crudeAsh: 0, moisture: 0 }), 4158);
  // 100% 지방: 940 × 0.912 = 857.3 → 8573 (범위 안, 9000 이하)
  assert.equal(estimateKcalPerKg({ crudeProtein: 0, crudeFat: 100, crudeFiber: 0, crudeAsh: 0, moisture: 0 }), 8573);
  // 섬유만 60% 면 소화율이 음수 → 대사에너지 음수 → null
  assert.equal(estimateKcalPerKg({ crudeProtein: 0, crudeFat: 0, crudeFiber: 70, crudeAsh: 0, moisture: 0 }), null);
});

test("kcal 추정 — 하나라도 비면 null", () => {
  assert.equal(estimateKcalPerKg({ crudeProtein: 26, crudeFat: 15, crudeFiber: null, crudeAsh: 8, moisture: 10 }), null);
  assert.equal(estimateKcalPerKg({}), null);
});

test("kcal 추정 — 합이 100 넘으면 읽기 오류로 보고 null", () => {
  assert.equal(estimateKcalPerKg({ crudeProtein: 60, crudeFat: 30, crudeFiber: 5, crudeAsh: 8, moisture: 10 }), null);
});

test("kcal 추정 — 탄수 0 (합이 정확히 100) 은 계산함", () => {
  // NFE 0 · 총 285 + 188 + 4.1×10 = 514 · 건물 섬유 10/90×100 = 11.111 · 소화율 91.2 − 15.889 = 75.311
  // 가소화 514 × 0.75311 = 387.10 · 대사 387.10 − 52 = 335.10 → 3351
  assert.equal(estimateKcalPerKg({ crudeProtein: 50, crudeFat: 20, crudeFiber: 10, crudeAsh: 10, moisture: 10 }), 3351);
});

test("RER — 10kg 는 약 394 kcal", () => {
  assert.equal(Math.round(restingKcal(10)), 394);
});

const now = new Date(2026, 8, 30); // 2026-09-30

test("나이 계산 — 달 단위", () => {
  assert.equal(ageMonths("2026-09", now), 0);
  assert.equal(ageMonths("2025-09", now), 12);
  assert.equal(Number.isNaN(ageMonths("", now)), true);
});

test("생애주기 — 경계값", () => {
  assert.equal(lifeStage({ birthYm: "2026-06", weightKg: 3 }, now), "puppyUnder4Months"); // 3개월
  assert.equal(lifeStage({ birthYm: "2026-05", weightKg: 3 }, now), "puppyGrowing"); // 4개월
  assert.equal(lifeStage({ birthYm: "2025-09", weightKg: 5 }, now), "adult"); // 소형 12개월 = 성견
  assert.equal(lifeStage({ birthYm: "2025-09", weightKg: 30 }, now), "puppyGrowing"); // 대형 12개월 = 아직 성장기
  assert.equal(lifeStage({ birthYm: "2019-09", weightKg: 10 }, now), "senior"); // 84개월
});

// 2026-10-14 산책 보정을 FEDIAF 2025 Table VII-7 기준으로 — 경계는 1시간 하나, 가산은 없다
const adult = (neutered, walkMinPerDay) => dailyKcalDetail({ birthYm: "2022-03", weightKg: 10, neutered, walkMinPerDay }, now);

test("하루 권장 — 성견 중성화: 산책 60분 이상 1.6, 미만 1.4 (경계 59 / 60)", () => {
  assert.equal(adult(true, 60).factor, 1.6);
  assert.equal(adult(true, 60).kcal, Math.round(restingKcal(10) * 1.6));
  assert.equal(adult(true, 59).factor, 1.4);
  assert.equal(adult(true, 0).factor, 1.4);
});

test("하루 권장 — 산책이 길어도 더하지 않는다 (120분 · 300분도 1.6)", () => {
  assert.equal(adult(true, 120).factor, 1.6);
  assert.equal(adult(true, 300).factor, 1.6);
});

test("하루 권장 — 중성화 안 한 성견: 1.8 / 1.6", () => {
  assert.equal(adult(false, 60).factor, 1.8);
  assert.equal(adult(false, 59).factor, 1.6);
});

test("하루 권장 — 7세 이상은 산책과 상관없이 1.4", () => {
  const senior = (walkMinPerDay) => dailyKcalDetail({ birthYm: "2015-01", weightKg: 10, neutered: true, walkMinPerDay }, now);
  assert.equal(senior(0).factor, 1.4);
  assert.equal(senior(200).factor, 1.4);
});

test("하루 권장 — 8kg 중성화 성견: 산책 40분 466, 60분 533", () => {
  const d = (walkMinPerDay) => dailyKcalDetail({ birthYm: "2022-03", weightKg: 8, neutered: true, walkMinPerDay }, now).kcal;
  assert.equal(d(40), 466);
  assert.equal(d(60), 533);
});

test("하루 권장 — 성장기는 산책 보정 안 함", () => {
  const p = dailyKcalDetail({ birthYm: "2026-05", weightKg: 3, neutered: false, walkMinPerDay: 200 }, now);
  assert.equal(p.factor, 2.0);
});

test("급여량 g — kcal 없으면 null", () => {
  assert.equal(gramsPerDay(500, 3500), 143);
  assert.equal(gramsPerDay(500, null), null);
  assert.equal(gramsPerDay(500, 0), null);
});

test("위험 식품 — 별칭·띄어쓰기, 없는 건 null", () => {
  assert.equal(findToxic("건포도 쿠키")?.name, "포도·건포도");
  assert.equal(findToxic("무설탕 껌")?.name, "자일리톨");
  assert.equal(findToxic("양파즙")?.name, "양파·마늘 (부추속 채소)");
  assert.equal(findToxic("다크 초콜릿")?.level, "toxic");
  assert.equal(findToxic("닭 가슴살"), null);
  assert.equal(findToxic(""), null);
});

test("위험 식품 — 1글자 별칭은 단어가 같을 때만 (파 ≠ 파스타)", () => {
  assert.equal(findToxic("파스타"), null);
  assert.equal(findToxic("파프리카"), null);
  assert.equal(findToxic("파 조금")?.level, "toxic");
  assert.equal(findToxic("술빵"), null);
});

test("위험 식품 — 제외어 (포도당은 포도 아님)", () => {
  assert.equal(findToxic("포도당 사탕"), null);
});

test("위험 식품 — 뼈는 독성이 아니라 주의", () => {
  assert.equal(findToxic("닭뼈")?.level, "caution");
  assert.equal(findToxic("뼈")?.level, "caution");
  assert.equal(findToxic("익힌 뼈")?.name, "뼈");
});

test("위험 식품 — 날고기·날달걀은 독성이 아니라 주의 (세균 · 2026-10-14)", () => {
  assert.equal(findToxic("날고기")?.level, "caution");
  assert.equal(findToxic("생닭 가슴살")?.name, "날고기·날달걀");
  assert.equal(findToxic("날달걀 노른자")?.level, "caution");
  assert.equal(findToxic("육회")?.level, "caution");
  assert.equal(findToxic("삶은 달걀"), null); // 익힌 것은 걸리지 않는다
  assert.equal(findToxic("닭 가슴살"), null);
  assert.equal(findToxic("생선구이"), null);
});

test("위험 식품 — 2026-10-18 점검의 오탐: 콜라겐·콜라비·맥주효모·생식빵은 안 걸린다", () => {
  assert.equal(findToxic("콜라겐 츄"), null);
  assert.equal(findToxic("콜라비"), null);
  assert.equal(findToxic("맥주효모"), null);
  assert.equal(findToxic("맥주 효모 영양제"), null); // 띄어 써도 제외어로 본다
  assert.equal(findToxic("생식빵"), null);
  assert.equal(findToxic("콜라")?.level, "toxic");
  assert.equal(findToxic("맥주")?.level, "toxic");
  assert.equal(findToxic("생식")?.level, "caution");
});

test("위험 식품 — 제외어가 있어도 나머지에 위험 식품이 있으면 걸린다 (포도와 포도당)", () => {
  assert.equal(findToxic("포도와 포도당")?.name, "포도·건포도");
  assert.equal(findToxic("포도당"), null);
  assert.equal(findToxic("콜라겐 츄와 콜라")?.level, "toxic");
});

test("위험 식품 — 아보카도는 목록에서 뺐음 (출처 없음)", () => {
  assert.equal(findToxic("아보카도"), null);
});

test("열량 단위 환산 — kcal/100g 은 ×10, kcal/kg 그대로, 무게 모르는 단위는 null", () => {
  const { kcalPerKgFromNote } = nutrition;
  assert.equal(kcalPerKgFromNote("320kcal / 100g"), 3200); // 네츄럴코어 (10/5 실험 yj19)
  assert.equal(kcalPerKgFromNote("320 kcal/100 g"), 3200);
  assert.equal(kcalPerKgFromNote("100g당 350kcal"), 3500);
  assert.equal(kcalPerKgFromNote("3,500 kcal/kg"), 3500);
  assert.equal(kcalPerKgFromNote("385 kcal/cup"), null);
  assert.equal(kcalPerKgFromNote("1개당 12kcal"), null);
  // 2026-10-07 3차 실험 — 시저 캔처럼 기준 무게가 100g 이 아닐 수도 있어 「열량 + 그램 수」로 일반화
  assert.equal(kcalPerKgFromNote("약 85Kcal / 100g"), 850);
  assert.equal(kcalPerKgFromNote("300 kcal / 354g"), 847);
  assert.equal(kcalPerKgFromNote("약 75Kcal"), null); // 기준 무게가 없으면 환산하지 않는다
  assert.equal(kcalPerKgFromNote("85kcal / 5g"), null); // 17,000 kcal/kg — 말이 안 되는 값은 버린다
  assert.equal(kcalPerKgFromNote("1165kcal/kg 198kcal/can"), 1165);
  assert.equal(kcalPerKgFromNote("198kcal/can"), null);
  assert.equal(kcalPerKgFromNote("L : 11~22 kg 약 75 kcal / M : 7~11 kg 약 50 kcal"), null); // kg 은 개 체중, 1개당 열량 (덴티페어리)
  assert.equal(kcalPerKgFromNote(null), null);
  assert.equal(kcalPerKgFromNote(""), null);
});

test("제품 키 — 대소문자·공백·기호를 걷어내 같은 제품이면 같은 키 (2026-10-05)", async () => {
  const { foodNameKey, foodKeyRange } = (await import("../lib/shared/foodKey.js")).default;
  assert.equal(foodNameKey("웰츠 독 어덜트"), "웰츠독어덜트");
  assert.equal(foodNameKey("Wealtz 독 어덜트 (2.1kg)"), "wealtz독어덜트21kg");
  assert.equal(foodNameKey("  NOW 나우 프레쉬 올브리드 · 어덜트  "), "now나우프레쉬올브리드어덜트");
  assert.equal(foodNameKey("웰츠독어덜트"), foodNameKey("웰츠 독-어덜트"));
  assert.equal(foodNameKey(null), "");
  assert.equal(foodNameKey("!!!"), "");
  assert.deepEqual(foodKeyRange("웰츠 "), { lo: "웰츠", hi: "웰츠" });
  assert.equal(foodKeyRange("웰"), null);
});

test("readLabel 하루 횟수 — API 가 요청을 거절한 실패만 돌려주고, 응답을 받은 뒤의 실패는 돌려주지 않는다 (2026-10-18)", async () => {
  const label = await import("../lib/label.js");
  const { isUnbilledFailure } = label.default ?? label;
  // label.js(CommonJS)가 require 로 받은 것과 같은 SDK 클래스를 써야 instanceof 가 맞는다 — ESM import 는 다른 사본을 준다
  const { createRequire } = await import("node:module");
  const sdk = createRequire(import.meta.url)("@anthropic-ai/sdk");
  const Anthropic = sdk.default ?? sdk;
  assert.equal(isUnbilledFailure(new Anthropic.APIError(429, undefined, "rate", undefined)), true);
  assert.equal(isUnbilledFailure(new Error("refusal")), false);
  assert.equal(isUnbilledFailure(new Error("parse_failed:max_tokens")), false);
  assert.equal(isUnbilledFailure("x"), false);
});

// ── 2026-10-30 기능 4차 C — 강아지 성장식 (국내 영양표준 표 2-7b = FEDIAF VII-8b, Klein 2019) ──────────
test("성장식 — 성체 10kg 예상 · 지금 5kg → p 0.5 → (254.1 − 67.5) × 5^0.75 = 186.6 × 3.3437 ≈ 624 kcal", () => {
  const d = dailyKcalDetail({ birthYm: "2026-05", weightKg: 5, neutered: false, walkMinPerDay: 30, expectedAdultKg: 10 }, now);
  assert.equal(d.stage, "puppyGrowing");
  assert.equal(d.kcal, 624);
  assert.deepEqual(d.growth, { expectedAdultKg: 10, ratio: 0.5 });
});

test("성장식 — 성체 10kg 예상 · 지금 3kg → p 0.3 → 213.6 × 3^0.75(2.2795) = 486.9 → 487", () => {
  const d = dailyKcalDetail({ birthYm: "2026-05", weightKg: 3, neutered: false, walkMinPerDay: 30, expectedAdultKg: 10 }, now);
  assert.equal(d.kcal, 487);
  assert.equal(d.factor, Math.round((d.kcal / restingKcal(3)) * 100) / 100 || d.factor);
});

test("성장식 — 4개월 미만도 예상 성체 체중이 있으면 성장식 (2kg / 3kg → p 0.667 → 164.1 × 1.6818 = 276)", () => {
  const d = dailyKcalDetail({ birthYm: "2026-07", weightKg: 2, neutered: false, walkMinPerDay: 0, expectedAdultKg: 3 }, now);
  assert.equal(d.stage, "puppyUnder4Months");
  assert.equal(d.kcal, 276);
});

test("성장식 — 예상 성체 체중이 없으면 기존 3.0 / 2.0 그대로", () => {
  assert.equal(dailyKcalDetail({ birthYm: "2026-07", weightKg: 2, neutered: false, walkMinPerDay: 0 }, now).factor, 3.0);
  const p = dailyKcalDetail({ birthYm: "2026-05", weightKg: 3, neutered: false, walkMinPerDay: 0 }, now);
  assert.equal(p.factor, 2.0);
  assert.equal(p.growth, undefined);
});

test("성장식 — 성견에겐 예상 성체 체중이 있어도 쓰지 않는다 · 지금 체중이 예상보다 크면 비율 1", () => {
  const a = dailyKcalDetail({ birthYm: "2022-03", weightKg: 8, neutered: true, walkMinPerDay: 40, expectedAdultKg: 8 }, now);
  assert.equal(a.kcal, 466);
  const { growthKcal } = nutrition;
  assert.equal(Math.round(growthKcal(12, 10)), Math.round(growthKcal(12, 12))); // p 1 로 잡힘 → 119.1 × 12^0.75 = 768
  assert.equal(Math.round(growthKcal(12, 10)), 768);
});

test("성장기 끝 — 예상 성체 체중으로 가늠 (지금 5kg 이라도 다 크면 30kg 이면 12개월에 아직 성장기)", () => {
  assert.equal(lifeStage({ birthYm: "2025-09", weightKg: 5 }, now), "adult");
  assert.equal(lifeStage({ birthYm: "2025-09", weightKg: 5, expectedAdultKg: 30 }, now), "puppyGrowing");
});

// ── 견종 데이터 — 형식 검사 · 깨진 줄은 건너뛴다 ──────────────────────────────
test("견종 — 지금 데이터는 형식 검사를 모두 통과하고, 보통값이 범위 안", async () => {
  const { BREEDS, BREED_WARNINGS } = (await import("../lib/shared/breeds.js")).default;
  assert.deepEqual([...BREED_WARNINGS], []);
  assert.ok(BREEDS.length >= 3);
  for (const b of BREEDS) {
    // 체중은 셋 다 있거나 셋 다 없다 (믹스견처럼 정할 수 없는 견종)
    if (b.adultKgTypical != null) assert.ok(b.adultKgMin <= b.adultKgTypical && b.adultKgTypical <= b.adultKgMax, b.id);
    else assert.equal(b.adultKgMin ?? b.adultKgMax, undefined, b.id);
    assert.ok(b.sources.length >= 1 && b.sources.every((s) => s.url.startsWith("https://")), b.id);
  }
});

test("견종 — 이름·영문·다른 표기로 찾고, 없으면 null", async () => {
  const { findBreed } = (await import("../lib/shared/breeds.js")).default;
  assert.equal(findBreed("말티즈")?.id, "maltese");
  assert.equal(findBreed(" 말 티즈 ")?.id, "maltese"); // 띄어쓰기·기호는 걷어내고 대조
  assert.equal(findBreed("POMERANIAN")?.id, "pomeranian");
  assert.equal(findBreed("우리집 믹스"), null);
  assert.equal(findBreed(""), null);
});

test("견종 — 깨진 줄·판정 문구·id 중복은 건너뛰고 경고, 나머지는 쓴다", async () => {
  const { parseBreeds } = (await import("../lib/shared/breeds.js")).default;
  const ok = { id: "a", nameKo: "가", nameEn: "A", sizeGroup: "소형", adultKgMin: 2, adultKgMax: 4, adultKgTypical: 3, notes: [], sources: [{ title: "t", url: "https://x.example" }] };
  const r = parseBreeds([
    ok,
    { ...ok, id: "b", adultKgTypical: 9 },                                     // 범위 밖
    { ...ok, id: "c", sizeGroup: "초소형" },
    { ...ok, id: "d", sources: [] },                                            // 출처 없음
    { ...ok, id: "e", notes: [{ text: "살찌기 쉬운 견종", source: "x" }] },     // 🔴 판정 문구
    { ...ok, id: "f", sources: [{ title: "t", url: "http://x.example" }] },     // https 아님
    ok,                                                                         // id 중복
    "문자열",
  ]);
  assert.deepEqual(r.rows.map((b) => b.id), ["a"]);
  assert.equal(r.warnings.length, 7);
  assert.deepEqual(parseBreeds({ not: "array" }).rows, []);
});

// ── 2026-10-30 기능 4차 D — 사람 음식 목록 ─────────────────────────────────────
test("사람 음식 — 지금 데이터는 형식 검사 통과 · 위험 식품 연결 id 는 실제로 있다", async () => {
  const { HUMAN_FOODS, HUMAN_FOOD_WARNINGS, humanKcalPerKg } = (await import("../lib/shared/humanFoods.js")).default;
  const { toxicById } = toxic;
  assert.deepEqual([...HUMAN_FOOD_WARNINGS], []);
  assert.ok(HUMAN_FOODS.length >= 5);
  for (const f of HUMAN_FOODS) if (f.toxicId) assert.ok(toxicById(f.toxicId), f.id);
  assert.equal(humanKcalPerKg({ kcalPer100g: 55 }), 550);
  assert.equal(humanKcalPerKg({ kcalPer100g: 0 }), null); // validFood 범위 1~9000 밖
});

test("사람 음식 — 깨진 줄·없는 위험 id·없는 카테고리는 건너뛰고 경고", async () => {
  const { parseHumanFoods } = (await import("../lib/shared/humanFoods.js")).default;
  const ok = { id: "a", name: "사과", category: "과일", kcalPer100g: 55, source: { title: "t", url: "https://x.example", itemName: "사과, 생것", version: "10.3" } };
  const r = parseHumanFoods([ok, { ...ok, id: "b", category: "디저트" }, { ...ok, id: "c", toxicId: "no-such" }, { ...ok, id: "d", kcalPer100g: -1 },
    { ...ok, id: "e", source: { title: "t", url: "https://x.example" } }, { ...ok, id: "f", toxicId: "grape-raisin" }]);
  assert.deepEqual(r.rows.map((f) => f.id), ["a", "f"]);
  assert.equal(r.warnings.length, 4);
});

test("위험 식품 — id 로 찾기", () => {
  const { toxicById } = toxic;
  assert.equal(toxicById("grape-raisin")?.name, "포도·건포도");
  assert.equal(toxicById("nope"), null);
  assert.equal(toxicById(undefined), null);
});

// ── 2026-10-30 기능 4차 E — 숫자로 비교 ───────────────────────────────────────
test("비교 — 지금 데이터는 형식 검사 통과, 정렬은 가격 싼 순 · 성분 높은 순, 숫자 없는 건 맨 뒤", async () => {
  const { COMPARE_ITEMS, COMPARE_WARNINGS, sortCompare, priceDateRange } = (await import("../lib/shared/compare.js")).default;
  assert.deepEqual([...COMPARE_WARNINGS], []);
  assert.ok(COMPARE_ITEMS.length >= 4);
  const feed = sortCompare(COMPARE_ITEMS, "feed", "pricePer1000kcal");
  assert.ok(feed.every((i) => i.kind === "feed"));
  // 열량 있는 것은 1,000kcal당 싼 순, 열량 미표기는 그 뒤에 kg당 싼 순
  const known = feed.filter((i) => i.pricePer1000kcal != null), unknown = feed.filter((i) => i.pricePer1000kcal == null);
  assert.deepEqual(feed, [...known, ...unknown]);
  for (let i = 1; i < known.length; i++) assert.ok(known[i - 1].pricePer1000kcal <= known[i].pricePer1000kcal);
  for (let i = 1; i < unknown.length; i++) assert.ok(unknown[i - 1].pricePerKg <= unknown[i].pricePerKg);
  const treat = sortCompare(COMPARE_ITEMS, "treat", "pricePer1000kcal");
  assert.equal(treat[treat.length - 1].pricePer1000kcal, null); // 열량 모르는 간식은 맨 뒤
  const prot = sortCompare(COMPARE_ITEMS, "treat", "crudeProtein");
  assert.ok(prot[0].crudeProtein >= prot[1].crudeProtein);
  assert.ok(priceDateRange(COMPARE_ITEMS).from <= priceDateRange(COMPARE_ITEMS).to);
});

test("비교 — 깨진 줄·판정 note·중복은 건너뛰고 경고, { method, items } 모양도 받는다", async () => {
  const { parseCompare, DEFAULT_METHOD } = (await import("../lib/shared/compare.js")).default;
  const ok = { kind: "feed", productName: "사료 가", brand: "b", prescription: false, crudeProtein: 26, crudeFat: 14, kcalPerKg: 3600, pricePerKg: 1, pricePer1000kcal: 1,
    priceSource: { url: "https://x.example", date: "2026-10-30", packSize: "2kg", price: 2 }, nutritionSource: { url: "https://x.example" }, meets: { aafcoAdult: true, fediafAdult: true }, note: "" };
  const r = parseCompare([ok, { ...ok, productName: "사료 나", note: "건강에 좋은 사료" }, { ...ok, productName: "사료 다", priceSource: { ...ok.priceSource, date: "2026-13-01" } },
    { ...ok, productName: "사료 라", kind: "human" }, ok]);
  assert.deepEqual(r.items.map((i) => i.productName), ["사료 가"]);
  assert.equal(r.warnings.length, 4);
  assert.equal(r.method, DEFAULT_METHOD);
  const o = parseCompare({ method: { criteria: ["기준 한 줄"], sources: [{ title: "AAFCO", url: "https://aafco.example" }] }, items: [ok] });
  assert.deepEqual(o.method.criteria, ["기준 한 줄"]);
  assert.equal(o.items.length, 1);
  assert.deepEqual(parseCompare("x").items, []);
});
