// 국내 인기 견종 — 등록 폼의 견종 목록 · 「다 크면 몇 kg?」 기본값 · 「우리 강아지」 카드의 접힘 「견종 정보」 (2026-10-30 기능 4차 C, 설계 3).
// 데이터: functions/data/breeds.json → scripts/genData.mjs → data/breeds.gen.ts (RAW). 여기서 형식을 검사해 BREEDS 로 만든다.
// 🔴 고정 데이터 · 출처 필수 · 질병 소인·「살찌기 쉬움」 같은 판정 문장 금지 — notes 에 금지어가 있으면 그 견종을 통째로 뺀다.
//    지금 JSON 은 예시 3건(sources.title 「예시 — 조사 결과로 교체」). 실제 20~30종은 조사 에이전트가 같은 형식으로 채운다.
import { RAW } from "./data/breeds.gen";
import { hasBannedWord, isExample, isObj, nameNorm, numIn, optional, parseAll, parseSources, strIn, warnOnce, type Parsed, type Source } from "./dataCheck";

export type SizeGroup = "소형" | "중형" | "대형";
export type BreedActivity = "낮음" | "보통" | "높음";

export type Breed = {
  id: string;
  nameKo: string;
  nameEn: string;
  /** 검색·대조용 다른 표기 (「몰티즈」「포메」). 설계 3 에는 없고 코드가 더한 선택 칸 */
  aliases: string[];
  /** 크기 — 믹스견·「푸들(크기 미구분)」처럼 정할 수 없으면 없음 */
  sizeGroup?: SizeGroup;
  /** 성체 체중 범위 kg (암·수 합침) · 보통값 — 셋 다 있거나 셋 다 없다 (믹스견은 없음 → 「다 크면 몇 kg?」 기본값 없음) */
  adultKgMin?: number;
  adultKgMax?: number;
  adultKgTypical?: number;
  /** 체중 숫자를 어느 출처에서 가져왔는지 (예: 「국립축산과학원」·「AKC」) */
  weightSource?: string;
  /** 평균 수명 — 숫자(년) 또는 「12~15」 같은 범위 글자 */
  lifespanYears?: number | string;
  /** 출처 있을 때만 */
  activity?: BreedActivity;
  origin?: string;
  /** 사실 한 줄 (+ 출처가 따로 있으면 source). 조사 파일은 문자열 배열로 줘도 된다 */
  notes: { text: string; source?: string }[];
  sources: Source[];
  /** 선정 근거 — 등록 통계 순위와 그 출처 */
  rank?: number;
  rankSource?: string;
};

const SIZES: SizeGroup[] = ["소형", "중형", "대형"];
const ACTIVITIES: BreedActivity[] = ["낮음", "보통", "높음"];
const isSize = (v: unknown): v is SizeGroup => SIZES.includes(v as SizeGroup);
const isActivity = (v: unknown): v is BreedActivity => ACTIVITIES.includes(v as BreedActivity);
const isKg = (v: unknown): v is number => numIn(v, 0.5, 100);

/** 한 줄 검사 — 틀리면 errors 에 이유를 적고 null */
export function parseBreed(row: Record<string, unknown>, errors: string[]): Breed | null {
  if (!strIn(row.id, 60) || !/^[a-z0-9_-]+$/.test(row.id)) errors.push("id: 영문 소문자·숫자·-_ 1~60자");
  if (!strIn(row.nameKo, 40)) errors.push("nameKo: 1~40자");
  if (!strIn(row.nameEn, 60)) errors.push("nameEn: 1~60자");
  const sizeGroup = optional(row, "sizeGroup", isSize, errors, "소형 | 중형 | 대형 또는 null");
  const kgs = [row.adultKgMin, row.adultKgTypical, row.adultKgMax];
  const noKg = kgs.every((v) => v === null || v === undefined);
  if (!noKg) {
    if (!kgs.every(isKg)) errors.push("adultKgMin/Typical/Max: 셋 다 0.5~100 숫자이거나 셋 다 null");
    else if (!((row.adultKgMin as number) <= (row.adultKgTypical as number) && (row.adultKgTypical as number) <= (row.adultKgMax as number))) errors.push("adultKg: Min ≤ Typical ≤ Max 여야 함");
  }
  const weightSource = optional(row, "weightSource", (v): v is string => strIn(v, 100), errors, "1~100자");
  const aliases = Array.isArray(row.aliases) ? row.aliases.filter((a): a is string => strIn(a, 40)).map((a) => a.trim()) : [];
  const lifespanYears = optional(row, "lifespanYears", (v): v is number | string => numIn(v, 1, 30) || (typeof v === "string" && /^\d{1,2}(\s*[~–-]\s*\d{1,2})?$/.test(v.trim())), errors, "1~30 숫자 또는 「12~15」");
  const activity = optional(row, "activity", isActivity, errors, "낮음 | 보통 | 높음");
  const origin = optional(row, "origin", (v): v is string => strIn(v, 60), errors, "1~60자");
  const rank = optional(row, "rank", (v): v is number => numIn(v, 1, 1000) && Number.isInteger(v), errors, "1~1000 정수");
  const rankSource = optional(row, "rankSource", (v): v is string => strIn(v, 300), errors, "1~300자");
  const notes: Breed["notes"] = [];
  if (row.notes !== undefined && row.notes !== null) {
    if (!Array.isArray(row.notes)) errors.push("notes: 배열");
    else row.notes.forEach((n, i) => {
      const text = typeof n === "string" ? n : isObj(n) ? n.text : undefined;
      const source = isObj(n) && strIn(n.source, 300) ? (n.source as string).trim() : undefined;
      if (!strIn(text, 200)) { errors.push(`notes[${i}]: 1~200자 문자열 또는 { text, source }`); return; }
      if (hasBannedWord(text)) { errors.push(`notes[${i}]: 판정·질병 문구 금지 (${text.slice(0, 20)}…)`); return; }
      notes.push({ text: text.trim(), ...(source ? { source } : {}) });
    });
  }
  const sources = parseSources(row.sources, errors);
  if (errors.length) return null;
  return {
    id: row.id as string, nameKo: (row.nameKo as string).trim(), nameEn: (row.nameEn as string).trim(), aliases,
    ...(sizeGroup ? { sizeGroup } : {}),
    ...(noKg ? {} : { adultKgMin: row.adultKgMin as number, adultKgMax: row.adultKgMax as number, adultKgTypical: row.adultKgTypical as number }),
    ...(weightSource ? { weightSource: weightSource.trim() } : {}),
    ...(lifespanYears !== undefined ? { lifespanYears: typeof lifespanYears === "string" ? lifespanYears.trim() : lifespanYears } : {}), ...(activity ? { activity } : {}), ...(origin ? { origin: origin.trim() } : {}),
    notes, sources, ...(rank !== undefined ? { rank } : {}), ...(rankSource ? { rankSource: rankSource.trim() } : {}),
  };
}

export const parseBreeds = (raw: unknown): Parsed<Breed> => parseAll(raw, "breeds", parseBreed);

const parsed = parseBreeds(RAW);
warnOnce(parsed.warnings);

/** 형식 검사를 통과한 견종 — 이름 가나다순 */
export const BREEDS: readonly Breed[] = parsed.rows.slice().sort((a, b) => a.nameKo.localeCompare(b.nameKo, "ko"));
export const BREED_WARNINGS: readonly string[] = parsed.warnings;

/** 사용자가 적은 견종 글자로 찾기 — 한글 이름·영문 이름·다른 표기 중 하나와 (공백·기호 빼고) 같으면 */
export function findBreed(name: string | null | undefined): Breed | null {
  if (!name) return null;
  const q = nameNorm(name);
  if (!q) return null;
  return BREEDS.find((b) => [b.nameKo, b.nameEn, ...b.aliases].some((n) => nameNorm(n) === q)) ?? null;
}

/** 아직 조사 결과로 안 바뀐 예시 줄인지 */
export const isExampleBreed = (b: Breed) => isExample(b.sources);
