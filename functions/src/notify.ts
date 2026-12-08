// 가족 알림 — 순수 로직 (2026-10-28 기능 3차 2). 보내는 함수(notifyFamily)는 index.ts, 시험: test/notify.test.mjs
//
// 🔴 숫자와 사실만. 「많이 줬어요」「잘했어요」 같은 판정 없음. 사람 음식이 위험 식품 고정 목록(findToxic)에
//    걸리면 앞에 「⚠ 독성」/「⚠ 주의」 표시만 붙인다 — AI 판단도, 설명 문장도 없다.
// 🔴 안 보내는 것: 자동 기록(auto: true — autoFeedTick 이 넣는 것) · 취소 표시 · 체중 기록 · 고치기.
//    트리거가 「만들 때」만 걸려 있어서 취소·고치기(update)와 체중(weights)은 애초에 안 들어온다. 자동 기록만 여기서 거른다.
import { findToxic } from "./shared/toxicFoods";
import type { FoodKind } from "./shared/types";

export type PushText = { title: string; body: string; link: string };

const TITLE = "견강하게";

/** 기록 줄과 같은 양 표기 — 「3개 (15 g)」 · 「2숟가락 (24 g)」 또는 「80 g」 */
export function amountText(amountG: number, pieces?: number | null, scoops?: number | null): string {
  if (pieces != null) return `${num(pieces)}개 (${num(amountG)} g)`;
  if (scoops != null) return `${num(scoops)}숟가락 (${num(amountG)} g)`;
  return `${num(amountG)} g`;
}

/** 소수는 한 자리까지만 (부동소수 꼬리 방지) */
function num(n: number): string {
  return String(Math.round(n * 10) / 10);
}

export function todayLink(dogId: string): string {
  return `/today?dog=${encodeURIComponent(dogId)}`;
}

/** 사료·간식·사람 음식 기록 알림 문구 */
export function recordPush(input: {
  dogId: string;
  dogName: string;
  byName: string;
  productName: string;
  kind: FoodKind | null; // 제품 문서가 없으면 null
  amountG: number;
  pieces?: number | null;
  scoops?: number | null; // 2026-11-16 인터뷰 근거 기능 2
}): PushText {
  const level = input.kind === "human" ? findToxic(input.productName)?.level : undefined;
  const mark = level === "toxic" ? "⚠ 독성 " : level === "caution" ? "⚠ 주의 " : "";
  return {
    title: TITLE,
    body: `${mark}${input.dogName} · ${input.byName}님이 ${input.productName} ${amountText(input.amountG, input.pieces, input.scoops)} 줬어요`,
    link: todayLink(input.dogId),
  };
}

/** 산책 기록 알림 문구 */
export function walkPush(input: { dogId: string; dogName: string; byName: string; minutes: number }): PushText {
  return { title: TITLE, body: `${input.dogName} · ${input.byName}님이 산책 ${num(input.minutes)}분`, link: todayLink(input.dogId) };
}

/** 이보다 오래된 기록은 알림을 안 보낸다 — 끊긴 동안 남긴 기록이 몇 시간 뒤 올라가면 「방금 줬다」로 읽힌다 (2026-11-29) */
export const NOTIFY_MAX_AGE_MS = 30 * 60 * 1000;

/** 이 기록으로 알림을 보낼지 — 자동 기록·처음부터 취소 표시된 기록·30분 넘게 지난 기록은 안 보낸다 */
export function shouldNotifyRecord(record: { auto?: unknown; cancelled?: unknown; at?: unknown }, now = Date.now()): boolean {
  if (record.auto === true || record.cancelled === true) return false;
  const at = record.at as { toMillis?: () => number } | undefined;
  return typeof at?.toMillis !== "function" || now - at.toMillis() <= NOTIFY_MAX_AGE_MS;
}

/** 받는 사람 — 그 개의 멤버에서 기록한 사람을 뺀 전원 (중복 없이) */
export function recipients(members: unknown, by: string): string[] {
  if (!Array.isArray(members)) return [];
  return [...new Set(members.filter((m): m is string => typeof m === "string" && m.length > 0 && m !== by))];
}

/** 이 오류면 그 토큰은 더 못 쓴다 → 토큰 문서를 지운다 (등록 안 됨 / 만료·잘못된 토큰) */
export function isDeadTokenError(code: string | undefined): boolean {
  return code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token";
}

// ── 기록 잊었을 때 알림 (2026-11-16 인터뷰 근거 기능 3) ────────────────────────
// 정한 시각에, 그 앞 REMINDER_WINDOW_H 시간 안에 그 강아지 기록이 하나도 없으면 한 번. 🔴 문구는 사실만 — 주라는 말이 아니라 기록이 없다는 것

/** 「앞 몇 시간」— 2026-11-16 진기 결정 3시간 */
export const REMINDER_WINDOW_H = 3;

export function reminderPush(input: { dogId: string; dogName: string }): PushText {
  return { title: TITLE, body: `${input.dogName} · 최근 ${REMINDER_WINDOW_H}시간 동안 남긴 기록이 없어요`, link: todayLink(input.dogId) };
}

/** 이 시각에 알림을 보낼지 — 기록(취소 안 한 것, 자동 기록 포함)이 하나라도 있으면 안 보낸다.
 *  자동 급여가 바로 이 시각에 들어갈 예정이면(같은 정시에 autoFeedTick 이 돈다) 안 보낸다 — 순서에 따라 헛알림이 된다 */
export function shouldRemind(input: {
  members: unknown;
  uid: string;
  records: { cancelled?: unknown }[];
  autoFeedHours: number[];
  hour: number;
}): boolean {
  if (!Array.isArray(input.members) || !input.members.includes(input.uid)) return false; // 가족에서 빠진 사람
  if (input.autoFeedHours.includes(input.hour)) return false;
  return !input.records.some((r) => r.cancelled !== true);
}
