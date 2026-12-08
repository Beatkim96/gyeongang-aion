// 급여량·열량 계산 — 🔴 AI가 아니라 공식. 프론트에서도 그대로 import 해서 쓴다 (스펙 5절).
//
// 근거
//  - 대사에너지(ME) 추정: NRC 4단계식 (국립축산과학원 「반려동물 사료 영양표준」 2024 표 2-2~2-4 = NRC 2006). 2026-10-30 에 수정 Atwater 에서 바꿈
//  - 탄수화물: 100 − 나머지 5개 (NFE) — 국내 표준의 「가용무질소물」과 같은 정의
//  - 휴식기 에너지(RER) = 70 × 체중(kg)^0.75 (NRC 2006)
//  - 하루 권장(MER) = RER × 보정계수. 계수는 AAHA 2021 영양·체중관리 가이드라인 Box 1 「Canine Life Stage Factors」 표와 대조함
//    (2026-09-30 확인, aaha.org/nutrition). 중성화 1.4–1.6 · 미중성화 1.6–1.8 · 비활동 1.0–1.2 · <4개월 3.0 · ≥4개월 2.0 · 가벼운 일 1.6–2.0
//    → 아래 표는 성견 계수를 각 구간의 **상단**에 두고 산책 시간으로 내리거나 올린다. 고칠 곳은 이 표 하나뿐.
//    ⚠️ 산책 보정(±0.2 · +0.4)은 AAHA 표에 없는 앱 자체 설계다 — 표 각주 「실내·비활동 반려동물은 덜 필요할 수 있다」를 숫자로 옮긴 것.
//    노령 1.4 는 AAHA 표에 따로 없고, NRC 2006 의 비활동·노령견 95~105 kcal/kg^0.75(= RER × 1.36~1.5) 사이 값.
import type { Dog, Guaranteed } from "./types";

type MaybeGuaranteed = { [K in keyof Guaranteed]?: number | null };

/**
 * 탄수화물 추정 (% = g/100g, 가용무질소물 NFE).
 * 탄수 = 100 − (수분 + 조단백 + 조지방 + 조섬유 + 조회분). 하나라도 없거나 음수면 null.
 * ⚠️ 조단백·조지방은 「이상」, 나머지는 「이하」 표기라 실제와 조금 다를 수 있는 추정값이다.
 */
export function estimateCarbPercent(f: MaybeGuaranteed): number | null {
  const { crudeProtein: p, crudeFat: fat, crudeFiber: fi, crudeAsh: a, moisture: m } = f;
  if ([p, fat, fi, a, m].some((v) => v === undefined || v === null || Number.isNaN(v))) return null;
  const carb = 100 - (m! + p! + fat! + fi! + a!);
  if (carb < 0) return null; // 읽기 오류일 가능성 — 추정하지 않는다
  return Math.round(carb * 10) / 10;
}

/**
 * 성분 5개로 kcal/kg 추정 — NRC 4단계식 (국립축산과학원 「반려동물 사료 영양표준」 2024 표 2-2~2-4 = NRC 2006 · Kienzle 2002).
 * 2026-10-30 기능 4차: 수정 Atwater(3.5·8.5·3.5)를 이 식으로 바꿨다 — 국내 표준에는 Atwater 식이 없고 이 식만 있다
 * (docs/research/2026-10-30_국내영양표준_대조.md 2-5절). 값은 예전보다 2~5% 높게 나온다 (급여량은 그만큼 줄어든다).
 *
 *  1. 총에너지(kcal/100g) = 5.7 × 조단백 + 9.4 × 조지방 + 4.1 × (가용무질소물 + 조섬유)
 *     가용무질소물(NFE) = 100 − 조단백 − 조지방 − 조섬유 − 조회분 − 수분 (estimateCarbPercent, 반올림 전 값)
 *  2. 에너지 소화율(%) = 91.2 − 1.43 × 건물 기준 조섬유(%)      건물 기준 조섬유 = 조섬유 ÷ (100 − 수분) × 100
 *  3. 가소화에너지 = 총에너지 × 소화율 ÷ 100
 *  4. 대사에너지(kcal/100g) = 가소화에너지 − 1.04 × 조단백
 *  → × 10 으로 kcal/kg. 1~9000 밖이면 읽기 오류로 보고 null (firestore.rules validFood 와 같은 선).
 * 🔴 사람 음식용 4-9-4 가 아니다. 파이썬 read_label.py estimate_kcal_per_kg 와 같은 식으로 유지할 것.
 */
export function estimateKcalPerKg(f: MaybeGuaranteed): number | null {
  if (estimateCarbPercent(f) === null) return null;
  const p = f.crudeProtein!, fat = f.crudeFat!, fi = f.crudeFiber!, a = f.crudeAsh!, m = f.moisture!;
  const dry = 100 - m;
  if (dry <= 0) return null; // 수분 100% — 건물이 없으면 소화율을 못 구한다
  const nfe = 100 - p - fat - fi - a - m;
  const gross = 5.7 * p + 9.4 * fat + 4.1 * (nfe + fi);
  const fiberDm = (fi / dry) * 100;
  const digestibility = 91.2 - 1.43 * fiberDm;
  const digestible = (gross * digestibility) / 100;
  const me = digestible - 1.04 * p;
  const kcalPerKg = Math.round(me * 10); // 100g → 1kg
  return kcalPerKg >= 1 && kcalPerKg <= 9000 ? kcalPerKg : null;
}

/**
 * 봉투에 kcal/kg 이 아닌 단위로 적힌 열량(kcalUnitNote 원문)을 kcal/kg 으로 환산.
 * 2026-10-05 실험에서 「320kcal / 100g」 표기(네츄럴코어)를 세 모델 다 원문 그대로 잘 남겼다 → 추정(3175) 대신 실측 3200 을 쓸 수 있음.
 * kcal/kg 그대로, 「N kcal / M g」 은 N ÷ M × 1000. kcal/cup·kcal/개 처럼 무게를 모르는 단위는 null (추정으로 넘어감).
 * 2026-10-07 3차 실험: 100g 고정이던 것을 「열량 + 그램 수」로 일반화 (시저 캔 「약 85Kcal / 100g」, 큰 캔 「300kcal / 354g」).
 * 파이썬 read_label.py kcal_per_kg_from_note 와 같은 규칙으로 유지할 것.
 */
export function kcalPerKgFromNote(note: string | null | undefined): number | null {
  if (!note) return null;
  const clean = note.replace(/,/g, "");
  // 「370 (kcal/100g)」처럼 숫자와 kcal 사이에 괄호가 끼기도 한다 (2026-11-19 영문 실험 en_06)
  const m = clean.match(/(\d+(?:\.\d+)?)\s*\(?\s*kcal/i);
  if (!m) {
    // 「92 per 100 g」처럼 kcal 글자 없이 「숫자 per 무게」만 적힌 경우 (열량 칸 원문이라 단위는 kcal, en_13 Tesco)
    // 무게 숫자가 없으면(「3.6 per g」) 1g 기준
    const bare = clean.match(/(\d+(?:\.\d+)?)\s*(?:per|\/)\s*(\d+(?:\.\d+)?)?\s*g(?:ram)?(?![a-z])/i);
    const per = bare ? (bare[2] === undefined ? 1 : Number(bare[2])) : 0;
    if (!bare || per <= 0) return null;
    const v = Math.round((Number(bare[1]) / per) * 1000);
    return v >= 100 && v <= 9000 ? v : null;
  }
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  const after = clean.slice((m.index ?? 0) + m[0].length);
  const before = clean.slice(0, m.index ?? 0);
  const inRange = (v: number) => (v >= 100 && v <= 9000 ? Math.round(v) : null);
  // kcal 바로 뒤가 「/kg」「per kg」(「ME/kg」 포함)이거나 바로 앞이 「kg당」일 때만 kg 표기 (2026-11-29 점검 B15 —
  // 예전엔 원문 어딘가에 kg 만 있어도 kg 으로 봐서 「350 kcal/100g (체중 5 kg 기준)」이 350 kcal/kg, 10배 낮게 잡혔다)
  if (/^\s*\)?\s*(?:ME\s*)?(?:\/|per)\s*kg/i.test(after) || /kg\s*당\s*$/i.test(before)) return inRange(n);
  // 「3.6kcal/g」「3.6 kcal per g」「g당 3.6kcal」 — 숫자 없는 g 은 1g 기준 (2026-11-26 점검 B3: 전엔 null → 추정으로 넘어갔다).
  // 숫자 붙은 g(「/100g」「100g당」)은 아래 GRAMS 가 맡는다 — 앞 글자가 숫자면 여기 안 걸리게
  if (/^\s*\)?\s*(?:\/|per)\s*g(?:ram)?(?![a-z])/i.test(after) || /(?:^|[^\d.\s])\s*g\s*당\s*$/i.test(before)) {
    const v = Math.round(n * 1000);
    return v >= 100 && v <= 9000 ? v : null;
  }
  // 열량 뒤에 나오는 그램 수를 기준 무게로 본다. 「100g당 85kcal」처럼 무게가 앞에 오면 전체에서 찾는다
  const GRAMS = /(\d+(?:\.\d+)?)\s*g(?![a-z])/i;
  const g = clean.slice((m.index ?? 0) + m[0].length).match(GRAMS) ?? clean.match(GRAMS);
  if (g && Number(g[1]) > 0) {
    const v = Math.round((n / Number(g[1])) * 1000);
    return v >= 100 && v <= 9000 ? v : null; // 사료 열량으로 말이 안 되는 값은 버린다 (지방 100% 가 약 8,500)
  }
  // 그램 기준이 없고 kg 이 어딘가 적혀 있으면 kg 표기로 본다 (예전 규칙 그대로).
  // 「11~22 kg 약 75 kcal」처럼 kg 이 개 체중이면 범위 밖이라 버린다 (2026-10-30 덴티페어리)
  if (/kg/i.test(note)) return inRange(n);
  return null;
}

export function restingKcal(weightKg: number): number {
  return 70 * Math.pow(weightKg, 0.75);
}

/**
 * 보정계수 표.
 * - 생애주기·중성화: AAHA 2021 Nutrition and Weight Management Guidelines, Box 1 (2026-09-30 대조)
 * - 산책 보정: FEDIAF Nutritional Guidelines 2025 (2025-09판) Table VII-7 (2026-10-14 원문 확인)
 *     하루 활동 1시간 미만(목줄 산책) 95 kcal/kg^0.75 = RER × 1.36 · 1~3시간 저강도 110 = RER × 1.57
 *     → 중성화 성견 1.4 / 1.6 과 3% 안에서 일치. 경계는 「1시간」 하나뿐이다.
 *   🔴 2026-10-14 에 고침: 예전엔 30·90·120분 경계에 +0.2/+0.4 가산이 있었는데, 목줄 산책에 대한 근거가 없어 뺐다
 *      (FEDIAF 는 1~3시간 저강도를 통째로 110 으로 묶는다. 125 는 고강도, 150~175 는 3~6시간 작업견).
 *      8kg·중성화·산책 40분이 533 → 466 kcal 로 바뀌었다 (예전 값은 FEDIAF 대비 약 18% 높았다).
 * - 견강하게가 정한 것 (출처에 없음): ① 보호자가 적은 「산책 분」을 FEDIAF 의 「활동 시간」으로 읽는 것
 *     ② 중성화하지 않은 개에도 같은 폭(−0.2)을 적용하는 것 (FEDIAF 에는 개의 중성화 구분이 없다)
 * 상세: docs/research/2026-10-14_영양_산책보정과_생식.md
 */
export const FACTOR = {
  puppyUnder4Months: 3.0, // AAHA: <4 mo 3.0
  puppyGrowing: 2.0, // AAHA: ≥4 mo 2.0
  adultNeutered: 1.6, // AAHA: 1.4–1.6 의 상단 = FEDIAF 110 (1.57). 산책 60분 미만이면 −0.2 → 1.4 = FEDIAF 95 (1.36)
  adultIntact: 1.8, // AAHA: 1.6–1.8 의 상단. 산책 60분 미만이면 −0.2 → 1.6 (폭은 위 ② 의 앱 판단)
  senior: 1.4, // FEDIAF 2025 Table VII-6 「>7세 95 (80–120)」 = 1.36. 활동 보정 숫자는 출처에 없어 고정
  /** 산책 시간 보정 — 계수에 더하는 값. 경계는 FEDIAF Table VII-7 의 1시간 */
  walk: [
    { minMin: 60, add: 0 },
    { minMin: 0, add: -0.2 },
  ],
  seniorFromMonths: 84, // 7세. FEDIAF: 「대부분의 연구가 7세를 쓴다, 다만 일반 규칙은 아니다」 (소형견은 더 늦다)
} as const;

/** 성장기가 끝나는 달 — 견종이 없으면 체중으로 가늠 (소형 10~12개월, 대형 18~24개월 · 스펙 5절) */
export function adultFromMonths(weightKg: number): number {
  if (weightKg < 10) return 12;
  if (weightKg < 25) return 15;
  return 18;
}

// 서울 연·월 — 서버는 UTC 라 매달 1일 00:00~08:59 에 한 달 적게 셌다 (2026-11-29 점검 B20)
const SEOUL_YM = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" });
export function ageMonths(birthYm: string, now = new Date()): number {
  const [y, mo] = birthYm.split("-").map(Number);
  if (!y || !mo) return NaN;
  const [cy, cm] = SEOUL_YM.format(now).split("-").map(Number);
  return (cy - y) * 12 + (cm - mo);
}

export type LifeStage = "puppyUnder4Months" | "puppyGrowing" | "adult" | "senior";

/** 성장기 끝은 「다 컸을 때 체중」으로 가늠하는 게 맞다 — 예상 성체 체중이 있으면 그걸, 없으면 지금 체중으로 (2026-10-30) */
export function lifeStage(dog: Pick<Dog, "birthYm" | "weightKg" | "expectedAdultKg">, now = new Date()): LifeStage {
  const months = ageMonths(dog.birthYm, now);
  if (months < 4) return "puppyUnder4Months";
  if (months < adultFromMonths(dog.expectedAdultKg ?? dog.weightKg)) return "puppyGrowing";
  if (months >= FACTOR.seniorFromMonths) return "senior";
  return "adult";
}

/**
 * 성장기 하루 권장 (2026-10-30 기능 4차 C) — 예상 성체 체중이 있을 때만.
 *   ME(kcal/일) = (254.1 − 135.0 × p) × BW^0.75,   p = 현재 체중 ÷ 예상 성체 체중
 * 국립축산과학원 「반려동물 사료 영양표준」 2024 표 2-7b 「8주-1년」 = FEDIAF 2025 Table VII-8b (Klein 등, 2019).
 * 근거: docs/research/2026-10-30_근거정리_국내해외.md 3절. (처음 설계의 NRC 지수식 130 × 3.2 × (e^(−0.87p) − 0.1) 은 10/30 정정으로 폐기)
 * 견강하게가 정한 것: p 가 1 을 넘으면(지금 체중 > 예상 성체 체중) 1 로 잡는다 — 성장 구간용 식이라 1 넘는 값은 뜻이 없다.
 */
export const GROWTH = { a: 254.1, b: 135.0 } as const;
export function growthKcal(weightKg: number, expectedAdultKg: number): number {
  const ratio = Math.min(weightKg / expectedAdultKg, 1);
  return (GROWTH.a - GROWTH.b * ratio) * Math.pow(weightKg, 0.75);
}

export type DailyKcalDetail = {
  rer: number;
  /** 성장식으로 계산했을 때는 kcal ÷ RER 로 환산한 값 (표시용) */
  factor: number;
  stage: LifeStage;
  kcal: number;
  /** 성장식(growthKcal)으로 계산했으면 그 입력 — 화면이 근거 줄을 그린다 */
  growth?: { expectedAdultKg: number; ratio: number };
};

export function dailyKcalDetail(
  dog: Pick<Dog, "birthYm" | "weightKg" | "neutered" | "walkMinPerDay" | "expectedAdultKg">,
  now = new Date(),
): DailyKcalDetail {
  const stage = lifeStage(dog, now);
  const rer = restingKcal(dog.weightKg);
  const puppy = stage === "puppyUnder4Months" || stage === "puppyGrowing";
  if (puppy && typeof dog.expectedAdultKg === "number" && dog.expectedAdultKg > 0) {
    const kcal = growthKcal(dog.weightKg, dog.expectedAdultKg);
    return { rer: Math.round(rer), factor: Math.round((kcal / rer) * 100) / 100, stage, kcal: Math.round(kcal),
      growth: { expectedAdultKg: dog.expectedAdultKg, ratio: Math.min(dog.weightKg / dog.expectedAdultKg, 1) } };
  }
  let factor: number;
  if (stage === "puppyUnder4Months") factor = FACTOR.puppyUnder4Months;
  else if (stage === "puppyGrowing") factor = FACTOR.puppyGrowing;
  else if (stage === "senior") factor = FACTOR.senior; // 7세 이상은 산책 보정 없이 고정 (출처에 활동별 숫자가 없다)
  else {
    // 산책 보정은 다 큰 개에만. 성장기는 성장 계수가 이미 크다
    const step = FACTOR.walk.find((w) => dog.walkMinPerDay >= w.minMin)!;
    // 1.6 − 0.2 가 1.4000000000000001 이 되지 않게 소수 둘째 자리로 맞춘다
    factor = Math.round(((dog.neutered ? FACTOR.adultNeutered : FACTOR.adultIntact) + step.add) * 100) / 100;
  }
  return { rer: Math.round(rer), factor, stage, kcal: Math.round(rer * factor) };
}

/** 하루 권장 kcal (스펙 5절 시그니처) */
export function dailyKcal(dog: Pick<Dog, "birthYm" | "weightKg" | "neutered" | "walkMinPerDay" | "expectedAdultKg">): number {
  return dailyKcalDetail(dog).kcal;
}

/** 이 사료로 하루 몇 g — 봉투 표기 kcal 우선, 없으면 추정값 */
export function gramsPerDay(kcalPerDay: number, kcalPerKg: number | null | undefined): number | null {
  if (!kcalPerKg || kcalPerKg <= 0) return null;
  return Math.round((kcalPerDay / kcalPerKg) * 1000);
}

/** 병원에서 받은 하루 양의 열량 (2026-11-16 인터뷰 근거 기능 1). 봉투 표기 kcal 우선, 없으면 추정값. 둘 다 없으면 null → 권장 열량을 그대로 쓴다 */
export function vetPlanKcal(amountG: number, food: { kcalPerKg?: number | null; kcalEstimated?: number | null } | null | undefined): number | null {
  if (!food || !(amountG > 0)) return null;
  const perKg = food.kcalPerKg != null && food.kcalPerKg > 0 ? food.kcalPerKg : food.kcalEstimated != null && food.kcalEstimated > 0 ? food.kcalEstimated : null;
  return perKg == null ? null : Math.round((amountG * perKg) / 1000);
}
