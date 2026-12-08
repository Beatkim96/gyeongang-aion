// 계산 공식 검증 — 극단값(0·경계·끝) 위주. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import nutrition from "../lib/shared/nutrition.js";
import toxic from "../lib/shared/toxicFoods.js";

const { estimateCarbPercent, estimateKcalPerKg, restingKcal, dailyKcalDetail, lifeStage, ageMonths, gramsPerDay, vetPlanKcal } = nutrition;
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
  // 2026-11-19 영문 실험 — 괄호 낀 표기 · kcal 글자 없는 표기
  assert.equal(kcalPerKgFromNote("370 (kcal/100g)"), 3700); // en_06 Hypro
  assert.equal(kcalPerKgFromNote("92 per 100 g"), 920); // en_13 Tesco
  assert.equal(kcalPerKgFromNote("75.0 kCal/100 g"), 750);
  assert.equal(kcalPerKgFromNote("12 per treat"), null);
  assert.equal(kcalPerKgFromNote("380 per cup"), null);
  assert.equal(kcalPerKgFromNote(null), null);
  assert.equal(kcalPerKgFromNote(""), null);
  // 2026-11-26 점검 B3 — g 단위(숫자 없는 g = 1g)
  assert.equal(kcalPerKgFromNote("3.6kcal/g"), 3600);
  assert.equal(kcalPerKgFromNote("3.6 kcal / g"), 3600);
  assert.equal(kcalPerKgFromNote("약 3.6Kcal/g"), 3600);
  assert.equal(kcalPerKgFromNote("3.6 kcal per gram"), 3600);
  assert.equal(kcalPerKgFromNote("g당 3.6kcal"), 3600);
  assert.equal(kcalPerKgFromNote("1g당 3.6kcal"), 3600);
  assert.equal(kcalPerKgFromNote("3.6 (kcal/g)"), 3600);
  assert.equal(kcalPerKgFromNote("3.6 per g"), 3600);
  assert.equal(kcalPerKgFromNote("12kcal/g"), null); // 12,000 kcal/kg — 말이 안 되는 값
  assert.equal(kcalPerKgFromNote("100g당 350kcal"), 3500); // 숫자 붙은 g 은 그대로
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

test("readLabel 실패 원인 — 몰림·과부하는 busy, 사진은 photo, 설정은 server (2026-11-26 점검 B4)", async () => {
  const label = await import("../lib/label.js");
  const { labelFailure } = label.default ?? label;
  const { createRequire } = await import("node:module");
  const sdk = createRequire(import.meta.url)("@anthropic-ai/sdk");
  const Anthropic = sdk.default ?? sdk;
  const err = (status) => Anthropic.APIError.generate(status, { error: { message: "x" } }, "x", new Headers());
  assert.deepEqual([labelFailure(err(429)).code, labelFailure(err(429)).reason], ["unavailable", "busy"]);
  assert.deepEqual([labelFailure(err(529)).code, labelFailure(err(529)).reason], ["unavailable", "busy"]); // overloaded — 전엔 「다시 찍어」로 떴다
  assert.equal(labelFailure(err(500)).reason, "busy");
  assert.equal(labelFailure(new Anthropic.APIConnectionError({ message: "down" })).reason, "busy");
  assert.deepEqual([labelFailure(err(401)).code, labelFailure(err(401)).reason], ["internal", "server"]);
  assert.equal(labelFailure(err(403)).reason, "server");
  assert.deepEqual([labelFailure(err(400)).code, labelFailure(err(400)).reason], ["invalid-argument", "photo"]);
  assert.equal(labelFailure(new Error("refusal")).reason, "photo");
  assert.equal(labelFailure(new Error("parse_failed:max_tokens")).reason, "photo");
  assert.equal(labelFailure(new TypeError("boom")).reason, "server");
  for (const e of [err(429), err(401), new Error("refusal"), "x"]) assert.match(labelFailure(e).message, /[가-힣]/);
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
    priceSource: { url: "https://x.example", date: "2026-10-30", packSize: "2kg", price: 2 }, nutritionSource: { url: "https://x.example" }, meets: { aafcoAdult: true, fediafAdult: true }, note: "",
    popularity: { rank: null, source: "네이버플러스 스토어 많이 구매한 BEST (주간)", date: "2026-11-23" } }; // 11/25 인기순 칸 — 필수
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

// 2026-11-27 A7 — 구매처 제휴 링크. 🔴 시험 값은 가짜 주소 (진짜 파트너 링크 아님)
test("구매처 링크 — https · 허용 호스트만, 플랫폼끼리 섞이면 실패, 없으면 null", async () => {
  const { parseCompareItem, isAffiliateUrl, AFFILIATE_HOSTS } = (await import("../lib/shared/compare.js")).default;
  const ok = { kind: "feed", productName: "사료 가", brand: "b", prescription: false, crudeProtein: 26, crudeFat: 14, kcalPerKg: 3600, pricePerKg: 1, pricePer1000kcal: 1,
    priceSource: { url: "https://x.example", date: "2026-10-30", packSize: "2kg", price: 2 }, nutritionSource: { url: "https://x.example" }, meets: { aafcoAdult: true, fediafAdult: true }, note: "",
    popularity: { rank: null, source: "네이버플러스 스토어 많이 구매한 BEST (주간)", date: "2026-11-23" } };
  const parse = (buy) => { const e = []; const r = parseCompareItem({ ...ok, buy }, e); return { r, e }; };
  assert.equal(parse(undefined).r.buy, null);
  assert.equal(parse({}).r.buy, null); // 링크가 하나도 없으면 없는 것과 같다
  assert.equal(parse({ checkedAt: "2026-11-27" }).r.buy, null);
  assert.deepEqual(parse({ coupang: "https://link.coupang.com/a/TEST01", checkedAt: "2026-11-27" }).r.buy, { coupang: "https://link.coupang.com/a/TEST01", checkedAt: "2026-11-27" });
  assert.deepEqual(parse({ naver: "https://naver.me/TEST02" }).r.buy, { naver: "https://naver.me/TEST02" });
  { const e = []; assert.equal(parseCompareItem({ ...ok, prescription: true, buy: { coupang: "https://link.coupang.com/a/TEST01" } }, e), null); assert.ok(e.some((m) => m.includes("처방식"))); } // 처방식엔 링크 X
  for (const bad of [
    { coupang: "http://link.coupang.com/a/TEST01" },        // https 아님
    { coupang: "https://www.coupang.com/vp/products/1" },  // 파트너 링크 아님 (그냥 상품 주소)
    { coupang: "https://link.coupang.com.evil.example/a" }, // 비슷한 이름
    { coupang: "https://naver.me/TEST02" },                // 플랫폼이 섞임
    { naver: "https://smartstore.naver.com/x/products/1" },
    { naver: "https://user:pw@naver.me/x" },
    { naver: "https://naver.me:8443/x" },
    { naver: "javascript:alert(1)" },
    { coupang: "https://link.coupang.com/a/TEST01", checkedAt: "2026-13-01" },
    { amazon: "https://amzn.to/x" },
    // 2026-11-27 검토: URL 해석기는 풀어 주지만 적힌 글자가 다른 것 · 우회 시도
    { naver: "https:naver.me/x" },                          // 슬래시 없음
    { naver: "https://@naver.me/x" },                       // 빈 계정 정보
    { naver: "https://naver.me:443/x" },                    // 기본 포트도 적지 않는다
    { naver: " https://naver.me/x" },                       // 앞 공백
    { naver: "https://na	ver.me/x" },                      // 탭
    { naver: "https://ｎａｖｅｒ.me/x" },                    // 전각 글자
    { coupang: "https://link.coupang。com/a/x" },           // 전각 마침표
    { coupang: "https://link.coupang.com./a/x" },           // 끝 점
    { coupang: "https://link.coupang.com\@evil.example/a" }, // 역슬래시
    { coupang: "https://link.coupang.com@evil.example/a" }, // 계정 정보 자리에 호스트
    { coupang: "https://evil.example/https://link.coupang.com/a" },
    { coupang: "https://evil.example#@link.coupang.com" },
    { coupang: "https://sub.link.coupang.com/a/x" },        // 하위 도메인
    { naver: "https://nаver.me/x" },                        // 키릴 а
    { naver: "https://naver.me" },                          // 경로 없음
    "https://link.coupang.com/a/TEST01",
  ]) { const { r, e } = parse(bad); assert.equal(r, null, JSON.stringify(bad)); assert.ok(e.some((x) => x.startsWith("buy")), JSON.stringify(bad)); }
  assert.equal(isAffiliateUrl("coupang", "https://LINK.COUPANG.COM/a/x"), true);
  // genData 의 빌드 전 검사와 같은 목록이어야 한다
  const scripts = await import("../scripts/affiliateHosts.mjs");
  assert.deepEqual(JSON.parse(JSON.stringify(AFFILIATE_HOSTS)), scripts.AFFILIATE_HOSTS);
  assert.deepEqual(scripts.checkBuyLinks([{ ...ok, buy: { coupang: "https://link.coupang.com/a/TEST01", naver: "https://naver.me/TEST02" } }]), []);
  assert.equal(scripts.checkBuyLinks([{ ...ok, buy: { coupang: "https://evil.example/a" } }, { ...ok, buy: { naver: "http://naver.me/x" } }, { ...ok, buy: { x: "1" } }]).length, 3);
  assert.deepEqual(scripts.checkBuyLinks({ items: [ok] }), []);
  assert.equal(scripts.checkBuyLinks([{ ...ok, prescription: true, buy: { coupang: "https://link.coupang.com/a/TEST01" } }]).length, 1); // 처방식엔 링크 X
  for (const v of ["https:naver.me/x", "https://@naver.me/x", " https://naver.me/x", "https://ｎａｖｅｒ.me/x", "https://naver.me:443/x"]) assert.equal(scripts.checkBuyLinks([{ ...ok, buy: { naver: v } }]).length, 1, v);
});

// 2026-11-29 법·문구 점검 M1 — 효과 낱말이 든 제품명엔 구매처 링크 금지 (두 검사가 같은 낱말 목록)
test("구매처 링크 — 제품명에 효과 낱말이 있으면 막는다 (compare.ts · genData 검사 둘 다)", async () => {
  const { parseCompareItem, EFFICACY_NAME_WORDS, EFFICACY_EXEMPT, efficacyWordsIn } = (await import("../lib/shared/compare.js")).default;
  const scripts = await import("../scripts/affiliateHosts.mjs");
  assert.deepEqual([...EFFICACY_NAME_WORDS], scripts.EFFICACY_NAME_WORDS);
  assert.deepEqual([...EFFICACY_EXEMPT], scripts.EFFICACY_EXEMPT);
  for (const p of [...EFFICACY_EXEMPT, ...EFFICACY_NAME_WORDS]) assert.doesNotMatch(p, /\(\?<[!=]/, `옛 사파리에서 오류: ${p}`);
  assert.equal(new Set(EFFICACY_NAME_WORDS).size, EFFICACY_NAME_WORDS.length, "겹치는 낱말 없음");
  const ok = { kind: "feed", productName: "사료 가", brand: "b", prescription: false, crudeProtein: 26, crudeFat: 14, kcalPerKg: 3600, pricePerKg: 1, pricePer1000kcal: 1,
    priceSource: { url: "https://x.example", date: "2026-10-30", packSize: "2kg", price: 2 }, nutritionSource: { url: "https://x.example" }, meets: { aafcoAdult: true, fediafAdult: true }, note: "",
    popularity: { rank: null, source: "네이버플러스 스토어 많이 구매한 BEST (주간)", date: "2026-11-23" } };
  const buy = { coupang: "https://link.coupang.com/a/TEST01" };
  for (const name of ["밥이보약 DOG 튼튼한 관절", "맘오리 다이어트안심 슬라이스", "고! 솔루션 센서티브 LID 오리", "덴티페어리 클로로필", "Sensitive Skin Salmon", "Adult Light",
    // 11/29 더한 것 · 띄어쓰기 · 예외 말이 있어도 다른 낱말이면 막는다
    "덴타스틱스", "Hypoallergenic Duck", "하이포알러제닉", "유리너리 S/O", "웨이트 컨트롤", "Overweight Care", "조인트 케어", "장 건강", "장건강", "간 건강", "입냄새 제거", "Dental Chew",
    "결석 예방", "당뇨 관리", "밥이보약 DOG 알맞은 체형", "하루유산균 리얼미트 혼합", "사이언스 다이어트 어덜트 라이트", "사이언스 다이어트 퍼펙트 웨이트", "오리 심장 건강", "심장 케어", "어덜트라이트",
    "닭 심장병 관리", "소 심장 영양제", "오리 심장 서포트", "한우 심장에 좋은 육포", "Cardiac Support", "더마 케어", "구취 제거 껌", "슬개골 보호", "Immune Boost", "Kidney Care", "치아씨드 치아 케어 껌"]) {
    const e = []; assert.equal(parseCompareItem({ ...ok, productName: name, buy }, e), null, name); assert.ok(e.some((m) => m.startsWith("buy") && m.includes("효과 낱말")), name);
    assert.equal(scripts.checkBuyLinks([{ ...ok, productName: name, buy }]).length, 1, name);
    // 링크가 없으면 제품 줄은 그대로 들어간다 (제품명 옮기기는 허용)
    assert.ok(parseCompareItem({ ...ok, productName: name }, []), name);
  }
  for (const name of ["도그랑 클래식", "나우 프레쉬 스몰브리드 어덜트", "오래 먹는 한우 롱츄 황태",
    "힐스 사이언스 다이어트 퍼피", "Hill's Science Diet Adult", "Limited Ingredient Diet 연어", "네츄럴 딜라이트 치킨", "Delight Chicken Stew", "소 심장 육포", "오리심장 져키", "동결건조 닭 심장", "닭연골 져키", "치아씨드 쿠키", "치아 씨드 비스킷"]) {
    assert.deepEqual(efficacyWordsIn(name), [], name);
    assert.ok(parseCompareItem({ ...ok, productName: name, buy }, []).buy, name);
    assert.deepEqual(scripts.checkBuyLinks([{ ...ok, productName: name, buy }]), [], name);
  }
});

// 2026-11-29 법·문구 점검 H2 — 기준 비교 줄은 조단백·조지방만 본 것이 드러나게, 미만은 숫자로, 처방식·간식은 없음
test("meetsLine — 범위를 문장에 넣고, 미만 낱말 없이 숫자, 처방식·간식은 null", async () => {
  const { meetsLine, COMPARE_ITEMS } = (await import("../lib/shared/compare.js")).default;
  const base = { meets: { aafcoAdult: true, fediafAdult: true }, prescription: false, dmProtein: 27.8, dmFat: 11.1 };
  assert.equal(meetsLine(base), "조단백·조지방은 AAFCO 2014 · FEDIAF 2025 성견 최소치(건물 기준) 이상");
  const low = meetsLine({ ...base, meets: { aafcoAdult: false, fediafAdult: false }, dmProtein: 16.24, dmFat: null });
  assert.equal(low, "건물 기준 조단백 이 제품 16.2% · 조지방 이 제품 모름 (AAFCO 2014 · FEDIAF 2025 성견 최소치 조단백 18.0% · 조지방 5.5%)");
  assert.doesNotMatch(low, /미만|부족|이상/);
  assert.equal(meetsLine({ ...base, prescription: true }), null);
  assert.equal(meetsLine({ ...base, meets: null }), null);
  for (const i of COMPARE_ITEMS) { const l = meetsLine(i); if (l) assert.match(l, /조단백/); if (i.kind === "treat" || i.prescription) assert.equal(l, null); }
});

test("구매처 링크 — 있든 없든 줄 세우기 · 고르기 결과가 같다 (정렬 · 강조 영향 0)", async () => {
  const { COMPARE_ITEMS, sortCompare, filterCompare } = (await import("../lib/shared/compare.js")).default;
  const withBuy = COMPARE_ITEMS.map((i, n) => ({ ...i, buy: n % 2 ? { coupang: "https://link.coupang.com/a/TEST" + n } : n % 3 ? { naver: "https://naver.me/T" + n } : null }));
  const noBuy = COMPARE_ITEMS.map((i) => ({ ...i, buy: null }));
  const ids = (xs) => xs.map((x) => x.id);
  for (const kind of ["feed", "treat"]) for (const by of ["popularity", "pricePer1000kcal", "pricePerKg", "crudeProtein", "crudeFat"]) for (const dir of ["asc", "desc"]) for (const basis of ["asFed", "dm"]) {
    assert.deepEqual(ids(sortCompare(withBuy, kind, by, { dir, basis })), ids(sortCompare(noBuy, kind, by, { dir, basis })), `${kind} ${by} ${dir} ${basis}`);
  }
  for (const f of [{}, { lifeStage: "adult" }, { size: "small", hideUnknown: true }, { exclude: ["닭"] }]) assert.deepEqual(ids(filterCompare(withBuy, f)), ids(filterCompare(noBuy, f)));
});

// 2026-11-16 인터뷰 근거 기능 1 — 병원에서 받은 양의 열량
test("vetPlanKcal — 봉투 표기 우선, 없으면 추정, 둘 다 없으면 null", () => {
  assert.equal(vetPlanKcal(40, { kcalPerKg: 3800 }), 152);
  assert.equal(vetPlanKcal(40, { kcalPerKg: 3800, kcalEstimated: 3500 }), 152);
  assert.equal(vetPlanKcal(40, { kcalPerKg: null, kcalEstimated: 3500 }), 140);
  assert.equal(vetPlanKcal(40, { kcalPerKg: 0, kcalEstimated: 3500 }), 140); // 0 은 표기 없음으로
  assert.equal(vetPlanKcal(40, { kcalPerKg: null }), null);
  assert.equal(vetPlanKcal(40, {}), null);
  assert.equal(vetPlanKcal(40, null), null);
  assert.equal(vetPlanKcal(0, { kcalPerKg: 3800 }), null);
  assert.equal(vetPlanKcal(33.3, { kcalPerKg: 3650 }), 122); // 121.545 → 반올림
});

// 2026-11-29 점검 B15 · B20
test("열량 원문 — kg 이 개 체중으로만 있고 /100g 이 있으면 100g 기준 (10배 낮게 잡지 않는다)", () => {
  const { kcalPerKgFromNote } = nutrition;
  assert.equal(kcalPerKgFromNote("350 kcal/100g (체중 5 kg 기준)"), 3500);
  assert.equal(kcalPerKgFromNote("3,500 kcal ME/kg"), 3500);
  assert.equal(kcalPerKgFromNote("kg당 3600kcal"), 3600);
  assert.equal(kcalPerKgFromNote("11~22 kg 약 75 kcal"), null); // 덴티페어리 그대로
});
test("나이 — 서울 연·월 기준 (UTC 서버가 매달 1일 새벽에 한 달 적게 세던 것)", () => {
  // 2026-12-01 00:30 서울 = 2026-11-30 15:30 UTC
  const seoulDec1 = new Date(Date.UTC(2026, 10, 30, 15, 30));
  assert.equal(ageMonths("2026-11", seoulDec1), 1);
  assert.equal(ageMonths("2025-12", seoulDec1), 12);
});
