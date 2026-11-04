// 고정 데이터(JSON → data/*.gen.ts) 형식 검사에 같이 쓰는 작은 도구 (2026-10-30 기능 4차).
// 원칙: 조사 에이전트가 JSON 을 통째로 바꿔도 코드는 돈다 — 깨진 줄은 건너뛰고 console.warn 으로 이유를 남긴다.
// 🔴 검사는 「형식」만. 숫자가 사실인지는 조사·검수가 본다.

export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export const isHttps = (s: unknown): s is string => {
  if (typeof s !== "string") return false;
  try { const u = new URL(s); return u.protocol === "https:" && !!u.hostname; } catch { return false; }
};

/** 범위 안 숫자 */
export const numIn = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;

/** 1~max 자 문자열 (앞뒤 공백 빼고) */
export const strIn = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length >= 1 && v.length <= max;

/** 없거나 null 이면 undefined, 있으면 검사 통과한 값. 검사에 걸리면 errors 에 적고 undefined */
export function optional<T>(row: Record<string, unknown>, key: string, ok: (v: unknown) => v is T, errors: string[], what: string): T | undefined {
  const v = row[key];
  if (v === undefined || v === null) return undefined;
  if (ok(v)) return v;
  errors.push(`${key}: ${what}`);
  return undefined;
}

/** 출처 목록 — { title, url(https) } 하나 이상 */
export type Source = { title: string; url: string };
export function parseSources(v: unknown, errors: string[], key = "sources"): Source[] {
  if (!Array.isArray(v) || v.length === 0) { errors.push(`${key}: 출처가 하나 이상 있어야 함`); return []; }
  const out: Source[] = [];
  v.forEach((s, i) => {
    if (isObj(s) && strIn(s.title, 200) && isHttps(s.url)) out.push({ title: s.title.trim(), url: s.url });
    else errors.push(`${key}[${i}]: { title, url(https) } 여야 함`);
  });
  return out;
}

/** 견종·비교 설명에 넣으면 안 되는 말 — 판정·효능·질병 (CLAUDE.md 절대 규칙). 걸리면 그 줄을 통째로 뺀다 */
export const BANNED_WORDS = /살찌|비만|과체중|질병|질환|유전병|건강에 좋|안전|추천|좋아요|괜찮|효능|예방|치료|관리가 필요/;
export const hasBannedWord = (s: string) => BANNED_WORDS.test(s);

export type Parsed<T> = { rows: T[]; warnings: string[] };

/** 배열을 한 줄씩 parseRow 로 바꾼다. 틀린 줄은 건너뛰고 경고. id 가 겹치면 뒤의 것을 건너뛴다 */
export function parseAll<T extends { id: string }>(raw: unknown, name: string, parseRow: (row: Record<string, unknown>, errors: string[]) => T | null): Parsed<T> {
  const warnings: string[] = [];
  if (!Array.isArray(raw)) return { rows: [], warnings: [`${name}: 파일이 배열이 아님`] };
  const rows: T[] = [];
  const seen = new Set<string>();
  raw.forEach((row, i) => {
    if (!isObj(row)) { warnings.push(`${name}[${i}]: 객체가 아님`); return; }
    const errors: string[] = [];
    const parsed = parseRow(row, errors);
    if (!parsed || errors.length) { warnings.push(`${name}[${i}] ${String(row.id ?? row.productName ?? row.name ?? "")}: ${errors.join(" · ") || "형식 오류"}`); return; }
    if (seen.has(parsed.id)) { warnings.push(`${name}[${i}] ${parsed.id}: id 가 겹침 — 건너뜀`); return; }
    seen.add(parsed.id);
    rows.push(parsed);
  });
  return { rows, warnings };
}

/** 경고를 한 번만 콘솔에 — 화면(브라우저)·서버(functions 로그) 어디서든 보이게 */
export function warnOnce(warnings: string[]): void {
  if (warnings.length && typeof console !== "undefined") console.warn(`[데이터 형식 경고 ${warnings.length}건]\n` + warnings.join("\n"));
}

/** 「예시」 표시 — 출처 제목이 「예시」로 시작하면 아직 조사 결과로 안 바뀐 줄 */
export const isExample = (sources: readonly Source[]) => sources.some((s) => s.title.startsWith("예시"));

/** 이름 비교용 — 소문자, 공백·기호 제거 */
export const nameNorm = (s: string) => s.toLowerCase().replace(/[^a-z0-9가-힣]/g, "");
