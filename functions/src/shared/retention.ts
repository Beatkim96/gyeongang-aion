// 「첫날 기록한 사람이 1·3·7일 뒤에도 기록했나」 — 실사용 테스트의 판정 숫자 (2026-10-10).
// Prom 은 주 단위 재방문인데 여기는 테스트가 며칠이라 일 단위로 본다.
// Firebase 를 모르는 순수 함수 — scripts/metrics.mjs 가 DB 에서 읽어 넘긴다. 화면은 쓰지 않으므로 index.ts 에서 내보내지 않는다.

export type RecordEvent = { uid: string; at: Date };

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 그 시각의 서울 날짜 (YYYY-MM-DD). 서버는 UTC 라 그대로 자르면 밤 9시 이후가 다음 날이 된다 */
export function dayKst(d: Date): string {
  return new Date(d.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

function daysByUser(events: RecordEvent[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const e of events) {
    const set = m.get(e.uid) ?? new Set<string>();
    set.add(dayKst(e.at));
    m.set(e.uid, set);
  }
  return m;
}

export type ReturnRow = {
  firstDay: string; // 그 사람들이 처음 기록한 날
  users: number;
  back: { d1: number; d3: number; d7: number }; // 정확히 N일 뒤에 다시 기록한 사람 수
  due: { d1: boolean; d3: boolean; d7: boolean }; // 그 N일 뒤가 이미 왔는지 — false 면 back 의 0 은 「아직 모름」
};

export function returnTable(events: RecordEvent[], now: Date): ReturnRow[] {
  const today = dayKst(now);
  const rows = new Map<string, ReturnRow>();
  for (const days of daysByUser(events).values()) {
    const first = [...days].sort()[0]; // YYYY-MM-DD 는 글자 순서 = 날짜 순서
    const row = rows.get(first) ?? {
      firstDay: first, users: 0, back: { d1: 0, d3: 0, d7: 0 },
      due: { d1: addDays(first, 1) <= today, d3: addDays(first, 3) <= today, d7: addDays(first, 7) <= today },
    };
    row.users += 1;
    if (days.has(addDays(first, 1))) row.back.d1 += 1;
    if (days.has(addDays(first, 3))) row.back.d3 += 1;
    if (days.has(addDays(first, 7))) row.back.d7 += 1;
    rows.set(first, row);
  }
  return [...rows.values()].sort((a, b) => a.firstDay.localeCompare(b.firstDay));
}

export function activeByDay(events: RecordEvent[]): { day: string; users: number }[] {
  const m = new Map<string, Set<string>>();
  for (const e of events) {
    const day = dayKst(e.at);
    const set = m.get(day) ?? new Set<string>();
    set.add(e.uid);
    m.set(day, set);
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, set]) => ({ day, users: set.size }));
}
