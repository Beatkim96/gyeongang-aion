// dailyFeed 자동 기록 — 순수 로직 (테스트용으로 index.ts 와 분리). 스케줄 함수 본체는 index.ts autoFeedTick.
//
// 결정 (2026-10-05, 진기): 자동 기록의 「누가 줬는지」= dailyFeed 를 설정한 사람(setBy).
//   시각은 개마다 정시 단위(morningHour/eveningHour, 기본 8·19) — 함수가 매시 정각에 한 번 돌면 되게 (분 단위면 하루 1,440번).
//   같은 날 같은 끼니는 문서 id 를 고정해서(auto_YYYY-MM-DD_morning) 두 번 돌아도 한 번만 들어간다.
import type { Dog, FeedTime } from "./shared/types";

export type DailyFeed = NonNullable<Dog["dailyFeed"]>;

/** 이 시각(0~23, 서울)에 넣어야 할 끼니. 보통 0개, 아침·저녁 시각이 같으면 2개 */
export function dueSlots(feed: DailyFeed, hour: number): FeedTime[] {
  const out: FeedTime[] = [];
  // 규칙을 거치지 않은 옛 문서·관리자 수정에도 버티게 — times 가 배열이 아니면 아무것도 안 넣는다 (2026-10-18 점검)
  if (!Array.isArray(feed.times)) return out;
  if (feed.times.includes("morning") && feed.morningHour === hour) out.push("morning");
  if (feed.times.includes("evening") && feed.eveningHour === hour) out.push("evening");
  return out;
}

/** 하루 한 끼니 한 번 — 문서 id 를 날짜+끼니로 고정 */
export function autoRecordId(day: string, slot: FeedTime): string {
  return `auto_${day}_${slot}`;
}

/** 서울 기준 날짜(YYYY-MM-DD)와 시각(0~23). 서버는 UTC 라 그냥 쓰면 하루 어긋난다 */
export function seoulDayHour(now: Date): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false,
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const hour = Number(get("hour")) % 24; // 일부 런타임이 자정을 "24" 로 준다
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour };
}
