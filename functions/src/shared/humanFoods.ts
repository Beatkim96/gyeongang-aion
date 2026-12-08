// 사람 음식 목록 — 기록 추가의 「사람 음식」 탭: 카테고리 → 품목 → g → kcal 자동 (2026-10-30 기능 4차 D, 설계 5).
// 데이터: functions/data/human_foods.json → scripts/genData.mjs → data/humanFoods.gen.ts (RAW). 여기서 형식을 검사해 HUMAN_FOODS 로.
// 🔴 열량은 농촌진흥청 국가표준식품성분표 항목에서만 (출처 필수). 위험 식품(toxicFoods.ts)에 해당하면 toxicId 로 연결해 경고를 먼저 보인다.
//    지금 JSON 은 예시 5건(source.title 「예시 — 조사 결과로 교체」). 실제 40~80품목은 조사 에이전트가 같은 형식으로 채운다.
import { RAW } from "./data/humanFoods.gen";
import { isHttps, isObj, numIn, optional, parseAll, strIn, warnOnce, type Parsed } from "./dataCheck";
import { TOXIC_FOODS, toxicById } from "./toxicFoods";

export const HUMAN_CATEGORIES = ["채소", "과일", "고기·생선", "유제품·달걀", "곡류·빵", "가공식품", "생식"] as const;
export type HumanCategory = (typeof HUMAN_CATEGORIES)[number];

export type HumanFood = {
  id: string;
  name: string;
  category: HumanCategory;
  /** 성분표에 항목이 없으면 null — 고를 수는 있고 「열량 모름」으로 기록된다 */
  kcalPer100g: number | null;
  proteinG?: number;
  fatG?: number;
  /** itemName: 성분표의 항목 이름 (열량이 없으면 null 일 수 있다) */
  source: { title: string; url: string; itemName: string | null; version: string };
  /** toxicFoods.ts 의 id — 있으면 고르는 순간 경고. 조사 파일은 위험 식품 이름(「포도·건포도」)으로 줘도 되고, 여기서 id 로 바꾼다 */
  toxicId?: string;
  /** 화면 「열량 출처」 옆에 붙는 사용자용 사실 한 줄 (해요체 — 「마른 상태(조리 전) 무게 기준이에요」).
   *  🔴 조사 메모(파일 이름 · 「앱」 · 「바꿔도 됨」 같은 내부 말)는 JSON 의 devNote 칸에 — devNote 는 여기로 옮기지 않아 화면에 안 나간다 (11/29 점검 M9) */
  note?: string;
};

const isCategory = (v: unknown): v is HumanCategory => HUMAN_CATEGORIES.includes(v as HumanCategory);
const isGram = (v: unknown): v is number => numIn(v, 0, 100);

export function parseHumanFood(row: Record<string, unknown>, errors: string[]): HumanFood | null {
  if (!strIn(row.id, 60) || !/^[a-z0-9_-]+$/.test(row.id)) errors.push("id: 영문 소문자·숫자·-_ 1~60자 (records.humanFoodId 로 저장된다)");
  if (!strIn(row.name, 60)) errors.push("name: 1~60자");
  if (!isCategory(row.category)) errors.push(`category: ${HUMAN_CATEGORIES.join(" | ")}`);
  const noKcal = row.kcalPer100g === null;
  if (!noKcal && !numIn(row.kcalPer100g, 0, 900)) errors.push("kcalPer100g: 0~900 숫자 (지방 100% 가 약 900) 또는 성분표에 항목이 없으면 null");
  const proteinG = optional(row, "proteinG", isGram, errors, "0~100 숫자");
  const fatG = optional(row, "fatG", isGram, errors, "0~100 숫자");
  const s = row.source;
  if (!isObj(s) || !strIn(s.title, 200) || !isHttps(s.url) || !strIn(s.version, 60) || !(strIn(s.itemName, 100) || (noKcal && s.itemName == null)))
    errors.push("source: { title, url(https), itemName(열량이 있으면 필수), version }");
  const rawToxic = optional(row, "toxicId", (v): v is string => typeof v === "string", errors, "문자열");
  const toxicId = rawToxic ? (toxicById(rawToxic)?.id ?? TOXIC_FOODS.find((t) => t.name === rawToxic.trim())?.id) : undefined;
  if (rawToxic && !toxicId) errors.push(`toxicId: toxicFoods.ts 에 없는 id·이름 (${rawToxic})`);
  const note = optional(row, "note", (v): v is string => strIn(v, 300), errors, "300자 이하");
  if (errors.length) return null;
  const src = s as Record<string, string>;
  return {
    id: row.id as string, name: (row.name as string).trim(), category: row.category as HumanCategory, kcalPer100g: noKcal ? null : (row.kcalPer100g as number),
    ...(proteinG !== undefined ? { proteinG } : {}), ...(fatG !== undefined ? { fatG } : {}),
    source: { title: src.title.trim(), url: src.url, itemName: typeof src.itemName === "string" ? src.itemName.trim() : null, version: src.version.trim() },
    ...(toxicId ? { toxicId } : {}),
    ...(note ? { note: note.trim() } : {}),
  };
}

export const parseHumanFoods = (raw: unknown): Parsed<HumanFood> => parseAll(raw, "human_foods", parseHumanFood);

const parsed = parseHumanFoods(RAW);
warnOnce(parsed.warnings);

/** 형식 검사를 통과한 품목 — 카테고리 순, 같은 카테고리 안에서는 이름 가나다순 */
export const HUMAN_FOODS: readonly HumanFood[] = parsed.rows.slice().sort((a, b) =>
  HUMAN_CATEGORIES.indexOf(a.category) - HUMAN_CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name, "ko"));
export const HUMAN_FOOD_WARNINGS: readonly string[] = parsed.warnings;

export const humanFoodById = (id: string | null | undefined) => (id ? HUMAN_FOODS.find((f) => f.id === id) ?? null : null);

/** 성분표 값 kcal/100g → foods.kcalPerKg (validFood 범위 1~9000 밖이면 null) */
export function humanKcalPerKg(f: Pick<HumanFood, "kcalPer100g">): number | null {
  if (f.kcalPer100g == null) return null;
  const v = Math.round(f.kcalPer100g * 10);
  return v >= 1 && v <= 9000 ? v : null;
}

/** 아직 조사 결과로 안 바뀐 예시 줄인지 */
export const isExampleHumanFood = (f: HumanFood) => f.source.title.startsWith("예시");
