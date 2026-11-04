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

/** 기록 줄과 같은 양 표기 — 「3개 (15 g)」 또는 「80 g」 */
export function amountText(amountG: number, pieces?: number | null): string {
  return pieces != null ? `${num(pieces)}개 (${num(amountG)} g)` : `${num(amountG)} g`;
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
}): PushText {
  const level = input.kind === "human" ? findToxic(input.productName)?.level : undefined;
  const mark = level === "toxic" ? "⚠ 독성 " : level === "caution" ? "⚠ 주의 " : "";
  return {
    title: TITLE,
    body: `${mark}${input.dogName} · ${input.byName}님이 ${input.productName} ${amountText(input.amountG, input.pieces)} 줬어요`,
    link: todayLink(input.dogId),
  };
}

/** 산책 기록 알림 문구 */
export function walkPush(input: { dogId: string; dogName: string; byName: string; minutes: number }): PushText {
  return { title: TITLE, body: `${input.dogName} · ${input.byName}님이 산책 ${num(input.minutes)}분`, link: todayLink(input.dogId) };
}

/** 이 기록으로 알림을 보낼지 — 자동 기록·처음부터 취소 표시된 기록은 안 보낸다 */
export function shouldNotifyRecord(record: { auto?: unknown; cancelled?: unknown }): boolean {
  return record.auto !== true && record.cancelled !== true;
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
