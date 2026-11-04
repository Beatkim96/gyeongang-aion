// 숫자로 비교 — /foods/compare (2026-10-30 기능 4차 E, 설계 6). 사료 20 · 간식 8(공식 성분 있는 것 전부, 2026-10-31) 을 가격·영양성분 숫자로만 줄 세운다.
// 데이터: functions/data/compare.json → scripts/genData.mjs → data/compare.gen.ts (RAW). 여기서 형식을 검사해 COMPARE_ITEMS 로.
// 🔴 「추천」이라는 말은 이 화면 제목에서만 (CLAUDE.md · 설계 6). 기준(어떤 숫자로 줄 세웠는지)을 같은 화면에 밝힌다.
//    개의 건강 상태·질병에 맞춘 추천 금지 — 처방식은 「처방식」 뱃지만, 어떤 질병용인지는 적지 않는다. note 에 판정·효능 말이 있으면 그 줄을 뺀다.
// 파일 모양: 배열(줄 목록). 또는 { method: { criteria: string[], sources: {title,url}[] }, items: [...] } 도 받는다 (기준 문구를 조사 쪽이 쓰고 싶을 때).
import { RAW } from "./data/compare.gen";
import { hasBannedWord, isHttps, isObj, numIn, parseSources, strIn, warnOnce, type Source } from "./dataCheck";
import { foodNameKey } from "./foodKey";

export type CompareKind = "feed" | "treat";

export type CompareItem = {
  /** 화면 key — kind + nameKey */
  id: string;
  kind: CompareKind;
  productName: string;
  brand: string;
  prescription: boolean;
  crudeProtein: number | null;
  crudeFat: number | null;
  kcalPerKg: number | null;
  pricePerKg: number | null;
  pricePer1000kcal: number | null;
  priceSource: { url: string; date: string; packSize: string; price: number };
  nutritionSource: { url: string };
  /** 성견 완전사료 최소치(조단백 18.0% · 조지방 5.5%, 건물 기준)와 비교한 결과. 간식은 기준 대상이 아니라 null */
  meets: { aafcoAdult: boolean; fediafAdult: boolean } | null;
  note: string;
};

export type CompareMethod = { criteria: string[]; sources: Source[] };

const isWebUrl = (s: unknown): s is string => {
  if (typeof s !== "string") return false;
  try { const u = new URL(s); return (u.protocol === "http:" || u.protocol === "https:") && !!u.hostname; } catch { return false; }
};
const validDate = (s: unknown): s is string => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const nullableNum = (row: Record<string, unknown>, k: string, lo: number, hi: number, errors: string[]): number | null => {
  const v = row[k];
  if (v === null || v === undefined) return null;
  if (numIn(v, lo, hi)) return v;
  errors.push(`${k}: ${lo}~${hi} 숫자 또는 null`);
  return null;
};

export function parseCompareItem(row: Record<string, unknown>, errors: string[]): CompareItem | null {
  if (row.kind !== "feed" && row.kind !== "treat") errors.push("kind: feed | treat");
  if (!strIn(row.productName, 100) || !foodNameKey(row.productName as string)) errors.push("productName: 1~100자 (영문·숫자·한글 포함)");
  if (!strIn(row.brand, 100)) errors.push("brand: 1~100자");
  if (typeof row.prescription !== "boolean") errors.push("prescription: true/false");
  const crudeProtein = nullableNum(row, "crudeProtein", 0, 100, errors);
  const crudeFat = nullableNum(row, "crudeFat", 0, 100, errors);
  const kcalPerKg = nullableNum(row, "kcalPerKg", 1, 9000, errors);
  const pricePerKg = nullableNum(row, "pricePerKg", 1, 10_000_000, errors);
  const pricePer1000kcal = nullableNum(row, "pricePer1000kcal", 1, 10_000_000, errors);
  const ps = row.priceSource;
  if (!isObj(ps) || !isHttps(ps.url) || !validDate(ps.date) || !strIn(ps.packSize, 40) || !numIn(ps.price, 1, 100_000_000))
    errors.push("priceSource: { url(https), date(YYYY-MM-DD), packSize, price(원) }");
  const ns = row.nutritionSource;
  // 성분 출처는 제조사 페이지가 http 뿐인 곳이 있어(더독) http 도 받는다. 가격 출처는 https 만
  if (!isObj(ns) || !(isHttps(ns.url) || isWebUrl(ns.url))) errors.push("nutritionSource: { url(http·https) }");
  const m = row.meets;
  const meetsOk = isObj(m) && typeof m.aafcoAdult === "boolean" && typeof m.fediafAdult === "boolean";
  if (!meetsOk && !(m === null && row.kind === "treat")) errors.push("meets: { aafcoAdult, fediafAdult } true/false (간식은 null 가능)");
  if (typeof row.note !== "string" || row.note.length > 600) errors.push("note: 600자 이하 문자열 (없으면 \"\")");
  else if (hasBannedWord(row.note)) errors.push("note: 판정·효능 문구 금지");
  if (errors.length) return null;
  const p = ps as Record<string, unknown>;
  return {
    id: `${row.kind}_${foodNameKey(row.productName as string)}`,
    kind: row.kind as CompareKind, productName: (row.productName as string).trim(), brand: (row.brand as string).trim(), prescription: row.prescription as boolean,
    crudeProtein, crudeFat, kcalPerKg, pricePerKg, pricePer1000kcal,
    priceSource: { url: p.url as string, date: p.date as string, packSize: (p.packSize as string).trim(), price: p.price as number },
    nutritionSource: { url: (ns as Record<string, unknown>).url as string },
    meets: meetsOk ? { aafcoAdult: (m as Record<string, boolean>).aafcoAdult, fediafAdult: (m as Record<string, boolean>).fediafAdult } : null,
    note: (row.note as string).trim(),
  };
}

/** 기준 문구 기본값 — 설계 6 ③. 파일이 method 를 주면 그걸 쓴다 */
export const DEFAULT_METHOD: CompareMethod = {
  criteria: [
    "후보: 국내 판매 순위에 오른 제품 중 제조사(또는 공식 수입사)가 성분을 공개한 제품",
    "사료 영양성분 기준: 성견 최소 조단백 18.0% · 조지방 5.5% (건물 기준) — AAFCO 2014 · FEDIAF 2025 Table III-3a · 국립축산과학원 반려동물 사료 영양표준(2024) 표 2-17b 가 같은 숫자예요. 「성견 최소치 이상」은 이 숫자와 비교한 결과예요",
    "간식은 완전사료 기준의 대상이 아니라 기준 비교를 하지 않아요. 봉투에 열량이 없는 제품(사료 · 간식)은 「열량 미표기」로 두고, 1,000 kcal당 가격 순에선 맨 뒤에 kg당 가격 순으로 붙여요",
    "순위에 넣은 제품은 가격 · 성분 출처를 두 번 따로 열어 확인했어요",
    "가격: 2026-10-30~31 조사. 다나와 최저가(배송비 포함) 또는 공식몰 판매가를 kg당 · 1,000 kcal당으로 바꿨어요. 가격은 바뀔 수 있어요",
    "줄 세우기: 고른 숫자 하나로만 (1,000 kcal당 가격 · kg당 가격은 싼 순, 조단백 · 조지방은 높은 순)",
  ],
  sources: [],
};

export type ParsedCompare = { items: CompareItem[]; method: CompareMethod; warnings: string[] };

export function parseCompare(raw: unknown): ParsedCompare {
  let list: unknown = raw;
  let method = DEFAULT_METHOD;
  const warnings: string[] = [];
  if (isObj(raw)) {
    list = raw.items;
    const m = raw.method;
    if (isObj(m)) {
      const errs: string[] = [];
      const criteria = Array.isArray(m.criteria) ? m.criteria.filter((c): c is string => strIn(c, 400) && !hasBannedWord(c)) : [];
      const sources = m.sources === undefined ? [] : parseSources(m.sources, errs, "method.sources");
      warnings.push(...errs);
      if (criteria.length) method = { criteria, sources };
      else warnings.push("compare.method.criteria: 비었거나 형식이 틀려 기본 문구를 씀");
    }
  }
  if (!Array.isArray(list)) return { items: [], method, warnings: [...warnings, "compare: 줄 목록(배열)이 없음"] };
  const items: CompareItem[] = [];
  const seen = new Set<string>();
  list.forEach((row, i) => {
    if (!isObj(row)) { warnings.push(`compare[${i}]: 객체가 아님`); return; }
    const errors: string[] = [];
    const item = parseCompareItem(row, errors);
    if (!item) { warnings.push(`compare[${i}] ${String(row.productName ?? "")}: ${errors.join(" · ")}`); return; }
    if (seen.has(item.id)) { warnings.push(`compare[${i}] ${item.productName}: 같은 제품이 두 번 — 건너뜀`); return; }
    seen.add(item.id);
    items.push(item);
  });
  return { items, method, warnings };
}

const parsed = parseCompare(RAW);
warnOnce(parsed.warnings);
export const COMPARE_ITEMS: readonly CompareItem[] = parsed.items;
export const COMPARE_METHOD: CompareMethod = parsed.method;
export const COMPARE_WARNINGS: readonly string[] = parsed.warnings;

export type CompareSort = "pricePer1000kcal" | "pricePerKg" | "crudeProtein" | "crudeFat";
export const SORT_LABEL: Record<CompareSort, string> = {
  pricePer1000kcal: "1,000kcal당 가격",
  pricePerKg: "kg당 가격",
  crudeProtein: "조단백",
  crudeFat: "조지방",
};
/** 가격은 싼 순, 성분은 높은 순. 숫자가 없는 제품은 맨 뒤 (모르는 걸 앞에 두지 않는다). 같으면 이름순 */
export function sortCompare(items: readonly CompareItem[], kind: CompareKind, by: CompareSort): CompareItem[] {
  const asc = by === "pricePer1000kcal" || by === "pricePerKg";
  return items.filter((i) => i.kind === kind).slice().sort((a, b) => {
    const x = a[by], y = b[by];
    if (x == null && y == null) {
      // 열량 미표기끼리는 kg당 가격으로 (2026-10-31 사료 20위 — 15~20위가 열량 미표기)
      if (by === "pricePer1000kcal" && a.pricePerKg != null && b.pricePerKg != null && a.pricePerKg !== b.pricePerKg) return a.pricePerKg - b.pricePerKg;
      return a.productName.localeCompare(b.productName, "ko");
    }
    if (x == null) return 1;
    if (y == null) return -1;
    return (asc ? x - y : y - x) || a.productName.localeCompare(b.productName, "ko");
  });
}

/** 가격 조사일 범위 — 「어떻게 골랐나요」 */
export function priceDateRange(items: readonly CompareItem[]): { from: string; to: string } | null {
  const ds = items.map((i) => i.priceSource.date).sort();
  return ds.length ? { from: ds[0], to: ds[ds.length - 1] } : null;
}

export const isExampleCompare = (i: CompareItem) => i.note.startsWith("예시");
