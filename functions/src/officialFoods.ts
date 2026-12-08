// 제품 미리 등록 (공식 표기) — 데이터 파일 한 줄을 검사하고 foods 문서 모양으로 바꾸는 순수 로직 (2026-10-28 기능 3차 5).
// 넣는 스크립트: scripts/seedOfficialFoods.mjs · 시험: test/officialFoods.test.mjs
//
// 🔴 성분 숫자는 AI 가 만들지 않는다. 제조사(또는 공식 수입사) 공식 페이지의 표기를 사람이 아닌 에이전트가 옮겨 적고,
//    다른 에이전트 2번 검수(checked2)를 통과한 줄만 넣는다. 여기는 「형식」만 본다 — 숫자가 맞는지는 검수가 본다.
// 🔴 숫자 범위는 firestore.rules 의 validFood 와 같게. 둘 중 하나를 바꾸면 다른 쪽도.
import { foodNameKey, foodNameTokens } from "./shared/foodKey";
import { estimateKcalPerKg, kcalPerKgFromNote } from "./shared/nutrition";
import { OFFICIAL_CREATOR } from "./shared/types";

export type OfficialStatus = "draft" | "checked1" | "checked2" | "needsHuman";

/** functions/data/official_foods.json 의 한 줄 */
export type OfficialRow = {
  productName: string;
  brand: string;
  kind: "feed" | "treat";
  prescription: boolean;
  crudeProtein: number | null;
  crudeFat: number | null;
  crudeFiber: number | null;
  crudeAsh: number | null;
  moisture: number | null;
  kcalPerKg: number | null;
  gramsPerPiece: number | null;
  sourceUrl: string;
  sourceCheckedAt: string; // YYYY-MM-DD
  quotes: Record<string, string>;
  status: OfficialStatus;
  note: string;
};

const STATUSES: OfficialStatus[] = ["draft", "checked1", "checked2", "needsHuman"];
/** 숫자 칸과 허용 범위 — validFood 와 같다 */
export const NUMBER_FIELDS = {
  crudeProtein: [0, 100],
  crudeFat: [0, 100],
  crudeFiber: [0, 100],
  crudeAsh: [0, 100],
  moisture: [0, 100],
  kcalPerKg: [1, 9000],
  gramsPerPiece: [0.1, 500],
} as const;
type NumberField = keyof typeof NUMBER_FIELDS;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function validDate(s: unknown): boolean {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function validHttps(s: unknown): boolean {
  if (typeof s !== "string") return false;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && !!u.hostname;
  } catch {
    return false;
  }
}

/** 형식 검사 — 틀린 이유 목록 (빈 배열이면 통과) */
export function checkRow(row: unknown): string[] {
  if (!isObj(row)) return ["한 줄이 객체가 아님"];
  const errors: string[] = [];
  const str = (k: string, max: number) => {
    const v = row[k];
    if (typeof v !== "string" || v.trim().length < 1 || v.length > max) errors.push(`${k}: 1~${max}자 문자열이어야 함`);
  };
  str("productName", 100);
  str("brand", 100);
  if (row.kind !== "feed" && row.kind !== "treat") errors.push("kind: feed 또는 treat");
  if (typeof row.prescription !== "boolean") errors.push("prescription: true/false");
  if (typeof row.productName === "string" && !foodNameKey(row.productName)) errors.push("productName: 영문·숫자·한글이 하나도 없어 nameKey 를 만들 수 없음");
  for (const [k, [lo, hi]] of Object.entries(NUMBER_FIELDS) as [NumberField, readonly [number, number]][]) {
    if (!(k in row)) { errors.push(`${k}: 칸이 없음 (모르면 null)`); continue; }
    const v = row[k];
    if (v === null) continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi) errors.push(`${k}: ${lo}~${hi} 숫자 또는 null`);
  }
  if (!validHttps(row.sourceUrl)) errors.push("sourceUrl: https 주소여야 함");
  if (!validDate(row.sourceCheckedAt)) errors.push("sourceCheckedAt: YYYY-MM-DD");
  if (!isObj(row.quotes)) errors.push("quotes: { 칸 이름: 원문 구절 } 객체");
  else {
    // 숫자마다 원문 구절 — 사람이 대조할 수 있게
    for (const k of Object.keys(NUMBER_FIELDS) as NumberField[]) {
      if (typeof row[k] === "number" && !(typeof row.quotes[k] === "string" && (row.quotes[k] as string).trim()))
        errors.push(`quotes.${k}: 숫자가 있으면 원문 구절도 있어야 함`);
    }
  }
  if (!STATUSES.includes(row.status as OfficialStatus)) errors.push(`status: ${STATUSES.join(" | ")}`);
  if (typeof row.note !== "string") errors.push("note: 문자열 (없으면 \"\")");
  return errors;
}

/** foods 문서 id — 같은 nameKey 면 같은 id (다시 넣으면 덮어쓰기 = 갱신) */
export function officialDocId(productName: string): string {
  return `official_${foodNameKey(productName)}`;
}

/** 검사를 통과한 줄 → foods 문서 칸 (createdAt 은 스크립트가 붙인다). quotes·status·note 는 DB 에 넣지 않는다 */
export function toFoodDoc(row: OfficialRow) {
  const nums: Record<string, number> = {};
  for (const k of ["crudeProtein", "crudeFat", "crudeFiber", "crudeAsh", "moisture"] as const) {
    if (typeof row[k] === "number") nums[k] = row[k] as number;
  }
  // 공식 열량이 「42.9kcal/30g」「100g당 85kcal」처럼 다른 단위로만 있으면 옮긴 원문(quotes.kcal)을 기존 환산식으로 kcal/kg 로 —
  // 옮겨 적는 쪽은 환산하지 않는다(설계). 환산이 안 되면 null 이고 아래 추정으로 넘어간다
  const fromNote = row.kcalPerKg == null ? kcalPerKgFromNote(row.quotes?.kcal) : null;
  const kcalPerKg = row.kcalPerKg ?? fromNote;
  const estimated = kcalPerKg == null ? estimateKcalPerKg(row) : null;
  return {
    id: officialDocId(row.productName),
    data: {
      kind: row.kind,
      productName: row.productName.trim(),
      nameKey: foodNameKey(row.productName.trim()),
      nameTokens: foodNameTokens(row.productName.trim(), row.brand.trim()), // 낱말 검색용 — 「덴티」처럼 라인명으로 찾기 (2026-11-25)
      brand: row.brand.trim(),
      ...nums,
      kcalPerKg: kcalPerKg ?? null, // 공식 표기가 없으면 null — 화면은 kcalEstimated 로 「추정」 뱃지
      // NRC 4단계식 계산 (2026-10-30, shared/nutrition.ts). 범위를 벗어나면(성분 오기) 넣지 않는다 — validFood 범위와 같게
      ...(estimated != null && estimated >= 1 && estimated <= 9000 ? { kcalEstimated: estimated } : {}),
      ...(row.gramsPerPiece != null ? { gramsPerPiece: row.gramsPerPiece } : {}),
      toxic: false,
      createdBy: OFFICIAL_CREATOR,
      sourceUrl: row.sourceUrl,
      sourceCheckedAt: row.sourceCheckedAt,
      prescription: row.prescription,
    },
  };
}

export type Plan = {
  insert: ReturnType<typeof toFoodDoc>[];
  skipped: { index: number; productName: string; reasons: string[] }[];
  notReady: { index: number; productName: string; status: string }[];
};

/** 파일 전체 → 넣을 것 / 형식 오류로 건너뛸 것 / 아직 검수 안 끝난 것 */
export function planRows(rows: unknown): Plan {
  const plan: Plan = { insert: [], skipped: [], notReady: [] };
  if (!Array.isArray(rows)) {
    plan.skipped.push({ index: -1, productName: "(파일)", reasons: ["파일이 배열이 아님"] });
    return plan;
  }
  const seen = new Map<string, number>();
  rows.forEach((row, index) => {
    const name = isObj(row) && typeof row.productName === "string" ? row.productName : "(이름 없음)";
    // 🔴 status === "checked2" 인 줄만 넣는다
    if (isObj(row) && row.status !== "checked2") {
      plan.notReady.push({ index, productName: name, status: String(row.status) });
      return;
    }
    const reasons = checkRow(row);
    if (reasons.length) { plan.skipped.push({ index, productName: name, reasons }); return; }
    const doc = toFoodDoc(row as OfficialRow);
    const dup = seen.get(doc.id);
    if (dup !== undefined) { plan.skipped.push({ index, productName: name, reasons: [`${dup}번 줄과 nameKey 가 같음 (${doc.data.nameKey})`] }); return; }
    seen.set(doc.id, index);
    plan.insert.push(doc);
  });
  return plan;
}
