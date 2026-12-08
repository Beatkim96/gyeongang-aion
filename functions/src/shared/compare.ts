// 숫자로 비교 — /foods/compare (2026-10-30 기능 4차 E, 설계 6). 사료 24 · 간식 13 (11/25 네이버 구매 BEST 30위 안 정확한 제품 추가. 처음엔 사료 20 · 간식 8 — 공식 성분 있는 것 전부, 2026-10-31) 을 가격·영양성분 숫자로만 줄 세운다.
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
  /** 수분 % — 없으면 건물 기준 값도 「모름」 */
  moisture: number | null;
  /** 건물 기준(수분 뺀) 조단백·조지방 %. 습식·건식을 같은 바탕에서 보려고 (2026-11-25) */
  dmProtein: number | null;
  dmFat: number | null;
  kcalPerKg: number | null;
  pricePerKg: number | null;
  pricePer1000kcal: number | null;
  priceSource: { url: string; date: string; packSize: string; price: number };
  nutritionSource: { url: string };
  /** 성견 완전사료 최소치(조단백 18.0% · 조지방 5.5%, 건물 기준)와 비교한 결과. 간식은 기준 대상이 아니라 null */
  meets: { aafcoAdult: boolean; fediafAdult: boolean } | null;
  note: string;
  /** 판매 순위 — 네이버플러스 스토어 「많이 구매한 BEST」(구매 데이터 기준, 주간). 순위 밖이면 rank null (2026-11-25) */
  popularity: Popularity;
  /** 제조사가 밝힌 생애주기 · 크기. null = 모름 (제조사 페이지에 없음). 「all」은 전연령 · 전견종이라고 적힌 것만 (2026-11-25 필터) */
  lifeStage: CompareLifeStage[] | null;
  size: CompareSize[] | null;
  /** 원재료 목록에 이름이 나온 동물성 원료(고기 · 생선 · 조개, 기름만 든 건 뺌). [] = 없음, null = 원재료 목록을 못 봄 */
  mainProteins: string[] | null;
  /** 생애주기 · 크기 · 원료를 확인한 페이지 (못 찾았어도 연 페이지를 남긴다) */
  ingredientsSource: { url: string; checkedAt: string } | null;
  /** 구매처 제휴 링크 (A7, 2026-11-27). 없으면 null — 화면에 아무것도 안 보인다. 🔴 줄 세우기 · 고르기에 절대 쓰지 않는다 (CLAUDE.md 제휴 링크 조건) */
  buy: BuyLinks | null;
};

/* ── 구매처 제휴 링크 (A7) — 근거 docs/research/2026-11-27_제휴링크_정책.md · 넣는 법 docs/ops/affiliate_links.md ── */
export const BUY_PLATFORMS = ["coupang", "naver"] as const;
export type BuyPlatform = (typeof BUY_PLATFORMS)[number];
/** 링크는 진기가 파트너 대시보드에서 만든 주소만. checkedAt = 링크가 살아 있는지 마지막으로 연 날 */
export type BuyLinks = { coupang?: string; naver?: string; checkedAt?: string };
/** 플랫폼별로 받는 링크 주소의 호스트 — 정확히 같아야 통과 (하위 도메인 · 비슷한 이름 X).
 *  🔴 functions/scripts/affiliateHosts.mjs 와 같아야 한다 (genData 가 빌드 전에 같은 검사로 멈춘다 · 시험이 둘을 비교) */
export const AFFILIATE_HOSTS: Readonly<Record<BuyPlatform, readonly string[]>> = {
  coupang: ["link.coupang.com", "coupa.ng"],
  naver: ["naver.me"],
};
/** https · 허용 호스트 · 계정 정보 · 포트 없음.
 *  글자 그대로 `https://호스트/` 로 시작해야 하고 공백 · 제어 문자 · 한글/전각 · 역슬래시가 있으면 안 된다 (2026-11-27 검토) —
 *  URL 해석기는 「https:naver.me」 · 전각 「ｎａｖｅｒ.me」 · 탭이 낀 주소도 naver.me 로 풀어 주는데, 화면 href 에는 적힌 글자가 그대로 들어가서
 *  눈으로 본 것과 해석이 달라질 틈을 없앤다 */
export function isAffiliateUrl(platform: BuyPlatform, s: unknown): s is string {
  if (typeof s !== "string" || s.length > 300 || !/^[!-~]+$/.test(s) || s.includes("\\")) return false;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && !u.username && !u.password && !u.port && AFFILIATE_HOSTS[platform].includes(u.hostname)
      && s.toLowerCase().startsWith(`https://${u.hostname}/`);
  } catch { return false; }
}
/** 화면에 그릴 순서 — 모든 제품이 같은 순서 (쿠팡 → 네이버) */
export function buyLinksOf(item: Pick<CompareItem, "buy">): { platform: BuyPlatform; url: string }[] {
  const b = item.buy;
  if (!b) return [];
  return BUY_PLATFORMS.flatMap((p) => (b[p] ? [{ platform: p, url: b[p] as string }] : []));
}
/** 목록 안에 링크가 하나라도 있는 플랫폼 — 그 플랫폼의 고지 문구만 띄운다 */
export function buyPlatformsIn(items: readonly Pick<CompareItem, "buy">[]): BuyPlatform[] {
  return BUY_PLATFORMS.filter((p) => items.some((i) => !!i.buy?.[p]));
}

/** 효과를 떠올리게 하는 낱말 — 제품명에 이게 있으면 그 줄엔 구매처 링크를 넣지 않는다 (2026-11-29 법·문구 점검 M1).
 *  제품명을 그대로 옮기는 건 허용이지만(CLAUDE.md), 효과 문장 옆에 수수료 링크가 붙으면 우리가 광고 주체가 된다(표시광고법).
 *  소문자로 비교 · 글자 일부만 맞아도 걸린다 · 낱말 속 빈칸은 띄어 쓰든 붙여 쓰든 걸린다(「장 건강」 = 「장건강」).
 *  2026-11-29 진기: 연골 · diet 는 원료·「사료」라는 뜻이라 뺌, 유산균은 유지. 🔴 functions/scripts/affiliateHosts.mjs 의 EFFICACY_NAME_WORDS 와 같아야 한다 (시험이 비교) */
export const EFFICACY_NAME_WORDS: readonly string[] = [
  "관절", "튼튼", "다이어트", "체중", "체형", "비만", "슬림", "라이트", "웨이트", "새티어티", "light", "weight", "satiety", "조인트", "joint", "모빌리티", "mobility",
  "센서티브", "sensitive", "알러지", "알레르기", "알러제닉", "allerg", "저자극", "아토피",
  "덴티", "덴탈", "덴타", "denta", "denti", "치석", "치아", "구강", "잇몸", "입 냄새",
  "면역", "피부", "모질", "피모", "스킨", "skin", "눈물", "눈 건강", "소화", "다이제스", "digest", "가스트로", "gastro", "장 건강", "유산균",
  "신장", "레날", "renal", "요로", "비뇨", "유리너리", "urinary", "결석", "심장", "간 건강", "헤파틱", "hepatic", "당뇨", "카밍", "calming",
  "카디악", "cardiac", "더마", "derma", "구취", "슬개골", "프로바이오틱", "probiotic", "이뮨", "immun", "키드니", "kidney", "anxiety", "diabet",
];
/** 비교 전에 이름에서 떼는 말 (정규식) — 브랜드 이름·다른 낱말 속에 든 글자·원료로서의 심장. 낱말 시작만 보는 방식은 쓰지 않는다
 *  (Hypoallergenic · Overweight 처럼 앞에 글자가 붙은 이름을 놓친다).
 *  🔴 뒤돌아보기 (?<! · (?<= 금지 — iOS 16.4 전 사파리는 오류를 던져, 링크가 생기면 비교 화면이 안 열린다 (시험이 막는다) */
export const EFFICACY_EXEMPT: readonly string[] = [
  "사이언스\\s*다이어트", "딜라이트", "하이라이트", "브라이트", "delight", "highlight", "lightly", "치아\\s*씨드",
  "(?:^|[^가-힣])(?:한우|소|닭|오리|양|돼지|칠면조)\\s*심장(?=\\s*(?:$|육포|져키|저키|큐브|트릿|슬라이스|간식))",
];
/** 제품명에 든 효과 낱말 (없으면 []) */
export function efficacyWordsIn(name: string): string[] {
  const n = EFFICACY_EXEMPT.reduce((s, p) => s.replace(new RegExp(p, "g"), " | "), name.normalize("NFKC").toLowerCase());
  return EFFICACY_NAME_WORDS.filter((w) => new RegExp(w.replace(" ", "\\s*")).test(n));
}

function parseBuy(row: Record<string, unknown>, errors: string[]): BuyLinks | null {
  const v = row.buy;
  if (v === undefined || v === null) return null;
  // 처방식 줄엔 제휴 링크를 붙이지 않는다 (2026-11-27 — 처방식 구매를 수수료 링크로 이끌지 않음)
  if (row.prescription === true) { errors.push("buy: 처방식 제품에는 구매처 링크를 넣지 않음"); return null; }
  const words = typeof row.productName === "string" ? efficacyWordsIn(row.productName) : [];
  if (words.length) { errors.push(`buy: 제품명에 효과 낱말(${words.join(" · ")})이 있어 구매처 링크를 넣지 않음`); return null; }
  if (!isObj(v)) { errors.push("buy: { coupang?, naver?, checkedAt? } 객체"); return null; }
  const extra = Object.keys(v).filter((k) => k !== "checkedAt" && !(BUY_PLATFORMS as readonly string[]).includes(k));
  if (extra.length) errors.push(`buy: 모르는 칸 ${extra.join(", ")} (coupang · naver · checkedAt 만)`);
  const out: BuyLinks = {};
  for (const p of BUY_PLATFORMS) {
    const s = v[p];
    if (s === undefined || s === null || s === "") continue;
    if (isAffiliateUrl(p, s)) out[p] = s;
    else errors.push(`buy.${p}: https 이고 호스트가 ${AFFILIATE_HOSTS[p].join(" · ")} 중 하나여야 함`);
  }
  if (v.checkedAt !== undefined && v.checkedAt !== null && !validDate(v.checkedAt)) errors.push("buy.checkedAt: YYYY-MM-DD");
  else if (typeof v.checkedAt === "string") out.checkedAt = v.checkedAt;
  return out.coupang || out.naver ? out : null;
}

export const LIFE_STAGES = ["puppy", "adult", "senior", "all"] as const;
export const SIZE_CLASSES = ["small", "medium", "large", "all"] as const;
export type CompareLifeStage = (typeof LIFE_STAGES)[number];
export type CompareSize = (typeof SIZE_CLASSES)[number];

/** date = 페이지에 적힌 집계 기준일, checkedAt = 우리가 연 날 */
export type Popularity = { rank: number | null; source: string; date: string; checkedAt: string | null; url: string | null };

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

/** 고른 값 목록 — null(모름) 또는 겹치지 않는 1개 이상. 「all」은 혼자만 */
function enumList<T extends string>(row: Record<string, unknown>, k: string, allowed: readonly T[], errors: string[]): T[] | null {
  const v = row[k];
  if (v === null || v === undefined) return null;
  const ok = Array.isArray(v) && v.length >= 1 && v.every((x) => allowed.includes(x as T)) && new Set(v).size === v.length
    && (!v.includes("all") || v.length === 1);
  if (!ok) { errors.push(`${k}: null 또는 [${allowed.join(" | ")}] 중 겹치지 않게 1개 이상 (all 은 혼자)`); return null; }
  return v as T[];
}

/** 원료 이름 목록 — null(모름) 또는 겹치지 않는 이름들. [] 는 「동물성 원료 없음」 */
function proteinList(row: Record<string, unknown>, errors: string[]): string[] | null {
  const v = row.mainProteins;
  if (v === null || v === undefined) return null;
  const ok = Array.isArray(v) && v.length <= 20 && v.every((x) => strIn(x, 12) && !hasBannedWord(x as string))
    && new Set(v.map((x) => String(x).trim())).size === v.length;
  if (!ok) { errors.push("mainProteins: null 또는 원료 이름(1~12자) 목록 — 겹치지 않게, 20개 이하"); return null; }
  return (v as string[]).map((x) => x.trim());
}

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
  const moisture = nullableNum(row, "moisture", 0, 99, errors);
  // 수분을 모르면 건물 기준 값도 모른다 — 파일에 숫자가 있어도 쓰지 않는다
  const dmProtein = moisture == null ? null : nullableNum(row, "dmProtein", 0, 100, errors);
  const dmFat = moisture == null ? null : nullableNum(row, "dmFat", 0, 100, errors);
  const pop = row.popularity;
  const rankOk = isObj(pop) && (pop.rank === null || (Number.isInteger(pop.rank) && numIn(pop.rank, 1, 10_000)));
  if (!isObj(pop) || !rankOk || !strIn(pop.source, 100) || hasBannedWord(pop.source as string) || !validDate(pop.date)
    || !(pop.checkedAt === undefined || validDate(pop.checkedAt)) || !(pop.url === undefined || isHttps(pop.url)))
    errors.push("popularity: { rank(1 이상 정수 또는 null), source, date(YYYY-MM-DD), checkedAt?(YYYY-MM-DD), url?(https) }");
  const ps = row.priceSource;
  if (!isObj(ps) || !isHttps(ps.url) || !validDate(ps.date) || !strIn(ps.packSize, 40) || !numIn(ps.price, 1, 100_000_000))
    errors.push("priceSource: { url(https), date(YYYY-MM-DD), packSize, price(원) }");
  const ns = row.nutritionSource;
  // 성분 출처는 제조사 페이지가 http 뿐인 곳이 있어(더독) http 도 받는다. 가격 출처는 https 만
  if (!isObj(ns) || !(isHttps(ns.url) || isWebUrl(ns.url))) errors.push("nutritionSource: { url(http·https) }");
  const m = row.meets;
  const meetsOk = isObj(m) && typeof m.aafcoAdult === "boolean" && typeof m.fediafAdult === "boolean";
  if (!meetsOk && !(m === null && row.kind === "treat")) errors.push("meets: { aafcoAdult, fediafAdult } true/false (간식은 null 가능)");
  const lifeStage = enumList(row, "lifeStage", LIFE_STAGES, errors);
  const size = enumList(row, "size", SIZE_CLASSES, errors);
  const mainProteins = proteinList(row, errors);
  const is = row.ingredientsSource;
  if (!(is === undefined || is === null || (isObj(is) && isWebUrl(is.url) && validDate(is.checkedAt))))
    errors.push("ingredientsSource: { url(http·https), checkedAt(YYYY-MM-DD) } 또는 null");
  if (typeof row.note !== "string" || row.note.length > 600) errors.push("note: 600자 이하 문자열 (없으면 \"\")");
  else if (hasBannedWord(row.note)) errors.push("note: 판정·효능 문구 금지");
  const buy = parseBuy(row, errors);
  if (errors.length) return null;
  const p = ps as Record<string, unknown>;
  return {
    id: `${row.kind}_${foodNameKey(row.productName as string)}`,
    kind: row.kind as CompareKind, productName: (row.productName as string).trim(), brand: (row.brand as string).trim(), prescription: row.prescription as boolean,
    crudeProtein, crudeFat, moisture, dmProtein, dmFat, kcalPerKg, pricePerKg, pricePer1000kcal,
    priceSource: { url: p.url as string, date: p.date as string, packSize: (p.packSize as string).trim(), price: p.price as number },
    nutritionSource: { url: (ns as Record<string, unknown>).url as string },
    meets: meetsOk ? { aafcoAdult: (m as Record<string, boolean>).aafcoAdult, fediafAdult: (m as Record<string, boolean>).fediafAdult } : null,
    note: (row.note as string).trim(),
    popularity: popularityOf(pop as Record<string, unknown>),
    lifeStage, size, mainProteins,
    ingredientsSource: isObj(is) ? { url: is.url as string, checkedAt: is.checkedAt as string } : null,
    buy,
  };
}

const popularityOf = (p: Record<string, unknown>): Popularity => ({
  rank: p.rank as number | null, source: (p.source as string).trim(), date: p.date as string,
  checkedAt: typeof p.checkedAt === "string" ? p.checkedAt : null, url: typeof p.url === "string" ? p.url : null,
});

/** 기준 문구 기본값 — 설계 6 ③. 파일이 method 를 주면 그걸 쓴다 */
export const DEFAULT_METHOD: CompareMethod = {
  criteria: [
    "후보: 국내 판매 순위에 오른 제품 중 제조사(또는 공식 수입사)가 성분을 공개한 제품",
    "사료 영양성분 기준: 성견 최소 조단백 18.0% · 조지방 5.5% (건물 기준) — AAFCO 2014 · FEDIAF 2025 Table III-3a · 국립축산과학원 반려동물 사료 영양표준(2024) 표 2-17b 가 같은 숫자예요. 줄마다 적힌 「조단백·조지방은 … 성견 최소치 이상」은 이 두 숫자와만 비교한 결과예요. 다른 영양소는 비교하지 않았어요. 처방식은 이 비교를 적지 않아요",
    "간식은 완전사료 기준의 대상이 아니라 기준 비교를 하지 않아요. 봉투에 열량이 없는 제품(사료 · 간식)은 「열량 미표기」로 두고, 1,000 kcal당 가격 순에선 맨 뒤에 kg당 가격 순으로 붙여요",
    "순위에 넣은 제품은 가격 · 성분 출처를 두 번 따로 열어 확인했어요",
    "가격: 2026-10-30~31 조사. 다나와 최저가(배송비 포함) 또는 공식몰 판매가를 kg당 · 1,000 kcal당으로 바꿨어요. 가격은 바뀔 수 있어요",
    "줄 세우기: 고른 숫자 하나로만. 오름차순 · 내림차순 둘 다 볼 수 있어요. 숫자가 없는 제품은 어느 쪽이든 맨 뒤예요",
    "인기순: 네이버플러스 스토어 「많이 구매한 BEST」 주간 순위(구매 데이터 기준)에서 그 제품을 가리키는 판매 페이지 중 가장 높은 순위예요. 맛 · 나이 구분 없이 브랜드 이름만 적힌 판매 페이지는 세지 않았어요. 네이버 안의 판매만 반영돼요",
    "생애주기 · 크기 · 원료: 제조사(또는 공식 수입사) 페이지에 적힌 것만 옮겼어요. 「전연령」 · 「전견종」이라고 적힌 제품은 모든 칸에 들어가요. 페이지에 없으면 「정보 없음」이에요. 원료는 원재료 목록에 이름이 나온 고기 · 생선 · 조개예요 (기름만 든 건 빼요)",
    "건물 기준: 봉투의 조단백 · 조지방을 수분을 뺀 값으로 바꾼 숫자예요 (봉투 값 ÷ (100 − 수분) × 100). 수분 표기가 없으면 「모름」이에요",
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

/** 성견 최소치(건물 기준 %) — AAFCO 2014 · FEDIAF 2025 가 같은 숫자 (DEFAULT_METHOD 기준 문구) */
export const ADULT_MIN_DM = { protein: 18.0, fat: 5.5 } as const;
const MIN_SRC = "AAFCO 2014 · FEDIAF 2025 성견 최소치";
const dmPct = (v: number | null) => (v == null ? "모름" : `${Number(v.toFixed(1))}%`);
/** 사료 줄의 기준 비교 한 줄 (2026-11-29 점검 H2). 조단백·조지방 두 숫자만 본 것이 문장 안에서 드러나게.
 *  - 둘 다 이상: 「조단백·조지방은 AAFCO 2014 · FEDIAF 2025 성견 최소치(건물 기준) 이상」
 *  - 아니면 「미만」 낱말 대신 숫자 차이 사실로: 「건물 기준 조단백 이 제품 16.2% · 성견 최소치 18.0% …」
 *  - 처방식 · 간식(meets null) 은 null — 그 제품 용도에 맞지 않는 기준이라 줄을 안 그린다 */
export function meetsLine(item: Pick<CompareItem, "meets" | "prescription" | "dmProtein" | "dmFat">): string | null {
  if (!item.meets || item.prescription) return null;
  if (item.meets.aafcoAdult && item.meets.fediafAdult) return `조단백·조지방은 ${MIN_SRC}(건물 기준) 이상`;
  return `건물 기준 조단백 이 제품 ${dmPct(item.dmProtein)} · 조지방 이 제품 ${dmPct(item.dmFat)} (${MIN_SRC} 조단백 ${ADULT_MIN_DM.protein.toFixed(1)}% · 조지방 ${ADULT_MIN_DM.fat.toFixed(1)}%)`;
}

/** 조단백·조지방 한 줄 뜻 — 비교 · 조건으로 찾기 화면이 같이 쓴다 (2026-11-25) */
export const CRUDE_DEF = "조단백 · 조지방은 단백질 · 지방이 최소 이만큼(%) 들어 있다는 봉투 보장값이에요.";

export type CompareSort = "popularity" | "pricePer1000kcal" | "pricePerKg" | "crudeProtein" | "crudeFat";
export type SortDir = "asc" | "desc";
/** 봉투 그대로(asFed) · 수분 뺀 값(dm, 건물 기준) — 조단백·조지방에만 닿는다 */
export type NutrientBasis = "asFed" | "dm";
export const SORT_LABEL: Record<CompareSort, string> = {
  popularity: "인기순 (판매 순위)",
  pricePer1000kcal: "1,000kcal당 가격",
  pricePerKg: "kg당 가격",
  crudeProtein: "조단백",
  crudeFat: "조지방",
};
/** 처음 고를 때의 방향 — 순위는 1위부터, 가격은 낮은 것부터, 성분은 많은 것부터 */
export const DEFAULT_DIR: Record<CompareSort, SortDir> = { popularity: "asc", pricePer1000kcal: "asc", pricePerKg: "asc", crudeProtein: "desc", crudeFat: "desc" };
/** 방향 이름 — 🔴 「싼 순」은 쓰지 않는다 (멘토: 싸 보인다). 좋고 나쁨이 아니라 숫자의 크고 작음만 */
export const DIR_LABEL: Record<CompareSort, Record<SortDir, string>> = {
  popularity: { asc: "순위 높은 순", desc: "순위 낮은 순" },
  pricePer1000kcal: { asc: "가격 낮은 순", desc: "가격 높은 순" },
  pricePerKg: { asc: "가격 낮은 순", desc: "가격 높은 순" },
  crudeProtein: { asc: "적은 순", desc: "많은 순" },
  crudeFat: { asc: "적은 순", desc: "많은 순" },
};

/** 줄 세우는 숫자 — 조단백·조지방은 basis 가 dm 이면 건물 기준 값 */
export function compareValue(item: CompareItem, by: CompareSort, basis: NutrientBasis = "asFed"): number | null {
  if (by === "popularity") return item.popularity.rank;
  if (by === "crudeProtein") return basis === "dm" ? item.dmProtein : item.crudeProtein;
  if (by === "crudeFat") return basis === "dm" ? item.dmFat : item.crudeFat;
  return item[by];
}

export type SortOpts = { dir?: SortDir; basis?: NutrientBasis };
/** 고른 숫자 하나로 줄 세운다. 숫자가 없는 제품(순위 밖 포함)은 방향과 상관없이 맨 뒤 (모르는 걸 앞에 두지 않는다). 같으면 이름순 */
export function sortCompare(items: readonly CompareItem[], kind: CompareKind, by: CompareSort, opts: SortOpts = {}): CompareItem[] {
  const sign = (opts.dir ?? DEFAULT_DIR[by]) === "asc" ? 1 : -1;
  const basis = opts.basis ?? "asFed";
  return items.filter((i) => i.kind === kind).slice().sort((a, b) => {
    const x = compareValue(a, by, basis), y = compareValue(b, by, basis);
    if (x == null && y == null) {
      // 열량 미표기끼리는 kg당 가격으로 (2026-10-31 사료 20위 — 15~20위가 열량 미표기). 방향은 고른 방향 그대로
      if (by === "pricePer1000kcal" && a.pricePerKg != null && b.pricePerKg != null && a.pricePerKg !== b.pricePerKg) return sign * (a.pricePerKg - b.pricePerKg);
      return a.productName.localeCompare(b.productName, "ko");
    }
    if (x == null) return 1;
    if (y == null) return -1;
    return sign * (x - y) || a.productName.localeCompare(b.productName, "ko");
  });
}

/** 판매 순위 기준일 범위 — 「어떻게 골랐나요」 */
export function popularityDateRange(items: readonly CompareItem[]): { from: string; to: string } | null {
  const ds = items.map((i) => i.popularity.date).sort();
  return ds.length ? { from: ds[0], to: ds[ds.length - 1] } : null;
}

/** 가격 조사일 범위 — 「어떻게 골랐나요」 */
export function priceDateRange(items: readonly CompareItem[]): { from: string; to: string } | null {
  const ds = items.map((i) => i.priceSource.date).sort();
  return ds.length ? { from: ds[0], to: ds[ds.length - 1] } : null;
}

/* ── 필터 (2026-11-25) — 생애주기 · 크기 · 보호자가 고른 원료 빼기. 🔴 질병 · 건강 상태 기준 필터는 만들지 않는다 (CLAUDE.md) ── */
export type CompareFilter = {
  lifeStage?: Exclude<CompareLifeStage, "all"> | null;
  size?: Exclude<CompareSize, "all"> | null;
  /** 빼고 볼 원료 이름 — mainProteins 에 하나라도 있으면 뺀다 */
  exclude?: readonly string[];
  /** 고른 조건에 대해 모르는 제품 숨기기 */
  hideUnknown?: boolean;
};
export const LIFE_STAGE_LABEL: Record<Exclude<CompareLifeStage, "all">, string> = { puppy: "퍼피", adult: "성견", senior: "시니어" };
export const SIZE_LABEL: Record<Exclude<CompareSize, "all">, string> = { small: "소형", medium: "중형", large: "대형" };

export type FilterField = "lifeStage" | "size" | "protein";
export type FilterResult = { match: "yes" | "no" | "unknown"; unknown: FilterField[] };

/** 한 제품이 고른 조건에 맞는지 — 맞음 · 안 맞음 · 모름(그 칸이 null). 안 맞는 칸이 하나라도 있으면 「안 맞음」 */
export function filterMatch(item: CompareItem, f: CompareFilter): FilterResult {
  const unknown: FilterField[] = [];
  let no = false;
  const check = (field: FilterField, want: string | null | undefined, have: readonly string[] | null) => {
    if (!want) return;
    if (have == null) unknown.push(field);
    else if (!have.includes(want) && !have.includes("all")) no = true;
  };
  check("lifeStage", f.lifeStage, item.lifeStage);
  check("size", f.size, item.size);
  const ex = f.exclude ?? [];
  if (ex.length) {
    if (item.mainProteins == null) unknown.push("protein");
    else if (item.mainProteins.some((p) => ex.includes(p))) no = true;
  }
  return { match: no ? "no" : unknown.length ? "unknown" : "yes", unknown };
}

/** 조건에 안 맞는 제품을 뺀다. 모르는 제품은 hideUnknown 이 아니면 남긴다 (화면에서 「정보 없음」 표시). 순서는 그대로 */
export function filterCompare(items: readonly CompareItem[], f: CompareFilter): CompareItem[] {
  return items.filter((i) => {
    const r = filterMatch(i, f);
    return r.match === "yes" || (r.match === "unknown" && !f.hideUnknown);
  });
}

/** 「빼고 볼 원료」 칩 — 그 종류(사료 · 간식) 제품의 원료 합집합. 많이 나온 것부터, 같으면 가나다순 */
export function proteinOptions(items: readonly CompareItem[], kind: CompareKind): string[] {
  const count = new Map<string, number>();
  for (const i of items) if (i.kind === kind) for (const p of i.mainProteins ?? []) count.set(p, (count.get(p) ?? 0) + 1);
  return [...count.keys()].sort((a, b) => (count.get(b)! - count.get(a)!) || a.localeCompare(b, "ko"));
}

export const isExampleCompare = (i: CompareItem) => i.note.startsWith("예시");

/** 비교 화면이 한 번에 그리는 줄 수 (11/29 점검 P5 — 폰에서 24줄이 11,000px). 나머지는 「더 보기」. e2e 도 이 값을 쓴다 */
export const COMPARE_PAGE_SIZE = 20
