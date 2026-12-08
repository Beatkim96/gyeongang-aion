// 병원 기록 (검진 결과지·진단서 보관) — 2026-11-25 경진대회 심사위원 제안 · 같은 날 규칙 개정으로 허용.
// dogs/{dogId}/vetDocs/{docId} + Cloud Storage vetDocs/{dogId}/{docId}/file.(jpg|pdf).
// 🔴 적힌 것을 그대로 옮기기만 한다 — 해석·요약·건강 판정 없음 (CLAUDE.md 「하지 않는 것」). 진단명·검사 수치 칸은 일부러 없다.
// 범위·길이는 firestore.rules 의 vetDocs 블록과 같게 — 하나를 바꾸면 다른 쪽도.
import type { TimestampLike } from "./types";

export const VET_DOC_KINDS = ["검진 결과지", "진단서", "처방전", "기타"] as const;
export type VetDocKind = (typeof VET_DOC_KINDS)[number];

/** 글자 칸 최대 길이 (규칙과 같게) */
export const VET_DOC_MAX = { clinic: 60, bodyCondition: 20, prescriptionFood: 100, notes: 200 } as const;

/** 올릴 수 있는 파일 최대 크기 — storage.rules 와 같게 */
export const VET_DOC_MAX_BYTES = 10 * 1024 * 1024;

/** 서류에서 옮겨 적은 항목 — 전부 선택. 적힌 그대로 (bodyCondition 은 「5/9」 처럼 글자 그대로) */
export type VetDocExtracted = {
  weightKg?: number; // 0 초과 120 미만 — 체중 기록과 같은 범위
  bodyCondition?: string; // 적힌 그대로 (예: "5/9", "BCS 3/5")
  prescriptionFood?: string; // 서류에 적힌 처방 사료 이름 그대로
  dailyAmountG?: number; // 하루 급여량 g — 0 초과 5000 이하 (급여 기록과 같은 범위)
  nextVisit?: string; // YYYY-MM-DD
  notes?: string; // 급여·다음 방문 안내 문장 그대로, 짧게
};

/** dogs/{dogId}/vetDocs/{docId} */
export type VetDoc = {
  kind: VetDocKind;
  date: string; // YYYY-MM-DD — 서류 날짜 (검사일·발행일)
  clinic?: string;
  storagePath: string; // vetDocs/{dogId}/{docId}/file.jpg | file.pdf
  by: string; // 올린 사람 — 본인만 (규칙)
  createdAt: TimestampLike; // 서버 시간
  extracted?: VetDocExtracted;
};

/** readVetDoc 이 돌려주는 값 — 화면이 확인 폼을 채우는 데만 쓴다 (저장은 사람이 확인한 뒤 화면에서) */
export type VetDocRead = {
  date: string | null;
  clinic: string | null;
  extracted: VetDocExtracted;
  readable: boolean;
  meta: { model: string; inputTokens: number; outputTokens: number; ms: number; costKrw: number; upscaled?: boolean };
};

/** 저장 파일 이름 — 규칙이 이 두 가지만 받는다 */
export function vetDocStoragePath(dogId: string, docId: string, isPdf: boolean): string {
  return `vetDocs/${dogId}/${docId}/file.${isPdf ? "pdf" : "jpg"}`;
}

/** 실제로 있는 날짜인 YYYY-MM-DD 인지 (2026-02-30 같은 건 아님) */
export function isYmd(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d && y >= 1990 && y <= 2100;
}

const text = (value: unknown, max: number): string | undefined => {
  if (typeof value !== "string") return undefined;
  const t = value.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : undefined;
};
/** min 초과 max 이하 숫자만 */
const inRange = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value > min && value <= max ? value : undefined;

/**
 * 옮겨 적은 값 정리 — 모양이 틀린 칸은 버린다 (고치거나 짐작해서 채우지 않는다).
 * AI 결과에도, 저장 직전 화면 입력에도 같은 기준을 쓴다. 빈 칸은 아예 키가 없다
 */
export function cleanVetDocExtracted(raw: Record<string, unknown> | null | undefined): VetDocExtracted {
  const r = raw ?? {};
  const out: VetDocExtracted = {};
  const weightKg = r.weightKg;
  if (typeof weightKg === "number" && Number.isFinite(weightKg) && weightKg > 0 && weightKg < 120) out.weightKg = weightKg; // 규칙: 0 < kg < 120
  const bodyCondition = text(r.bodyCondition, VET_DOC_MAX.bodyCondition);
  if (bodyCondition) out.bodyCondition = bodyCondition;
  const prescriptionFood = text(r.prescriptionFood, VET_DOC_MAX.prescriptionFood);
  if (prescriptionFood) out.prescriptionFood = prescriptionFood;
  const dailyAmountG = inRange(r.dailyAmountG, 0, 5000);
  if (dailyAmountG !== undefined) out.dailyAmountG = dailyAmountG;
  if (isYmd(r.nextVisit)) out.nextVisit = r.nextVisit;
  const notes = text(r.notes, VET_DOC_MAX.notes);
  if (notes) out.notes = notes;
  return out;
}

/** 병원 이름 정리 — 없거나 비면 undefined */
export function cleanClinic(value: unknown): string | undefined {
  return text(value, VET_DOC_MAX.clinic);
}
