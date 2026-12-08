// AI 호출 전체 하루 예산 (2026-11-29 보안 점검 M3) — 모든 사용자 합. 한 사람 상한(usage/{uid}/days)과 따로 한 번 더 막는다.
//
// 왜: 한 사람 상한만 있으면 구글 계정을 여러 개 만들어 곱하기로 늘릴 수 있다. 그러다 Anthropic 콘솔 월 한도($50 = 약 67,500원)에 닿으면
//     그 달 남은 기간 동안 성분표 읽기가 「모든 사람」에게 멈춘다. 하루 예산을 월 한도 / 30 보다 낮게 두면, 최악의 날이 30일 이어져도 월 한도 안이다.
// 무엇을 묶나: readLabel(성분표) · readVetDoc(병원 서류) · callLabTurn(AI 전화 실험실) — 셋 다 같은 ANTHROPIC_API_KEY 로 같은 월 한도를 쓴다.
//   callLab 은 허용 uid 만 쓰지만, 실험이 월 한도를 먹는 건 같아서 같이 센다 (실험을 많이 하면 그날 성분표 읽기가 먼저 막힐 수 있다 — 운영자가 아는 상태로)
// 어떻게: 문서 usage/_global/days/{서울 날짜} 하나. 호출 「전에」 트랜잭션으로 aiCalls 를 한 칸 잡고(동시 호출로 못 넘게),
//   끝나면 aiCostKrw 를 더한다. 횟수(aiCalls)와 금액(aiCostKrw) 중 하나라도 넘으면 막는다 — 금액은 끝나야 알아서, 몰려 들어올 땐 횟수가 먼저 막는다.
//   과금 안 된 실패(isUnbilledFailure)면 aiCalls 를 돌려준다. 규칙: usage/{uid} 는 본인만 읽는데 "_global" 은 어떤 uid 와도 안 맞아 아무도 못 읽는다(서버만).
// 🔴 숫자를 바꾸면 docs/audit/2026-11-29_보안수정.md 표도 같이
import { HttpsError } from "firebase-functions/v2/https";

/** 하루 전체 AI 호출 횟수 상한 (세 기능 합). 지금 사용자 수에서 보통 하루 수십 번 */
export const GLOBAL_DAILY_AI_CALLS = 400;
/** 하루 전체 AI 비용 상한 (원). 월 한도 67,500원 / 30 ≈ 2,250원 보다 낮게 */
export const GLOBAL_DAILY_AI_COST_KRW = 2000;

/**
 * 정해진 날만 올리는 상한 (서울 날짜) — 2026-12-18 AI:ON 본선 (11/29 진기 「본선날 AI 한도 높이자」). 다음 날 저절로 평소로 돌아간다.
 * 7,000원인 이유: 12월 나머지 30일이 모두 2,000원을 채워도 60,000 + 7,000 = 67,000원 < 월 한도 67,500원. 장당 약 9.5원이라 성분표 약 730장
 * 한 사람 성분표 상한도 그날만 60장(아래 labelReadsLimit, 한 계정으로 계속 시연할 수 있게). 병원 서류 10번은 그대로다
 */
export const GLOBAL_AI_LIMITS_BY_DAY: Readonly<Record<string, { calls: number; costKrw: number }>> = {
  "2026-12-18": { calls: 1400, costKrw: 7000 },
};

/** 한 사람 하루 성분표 장수 — 본선 날만 60 (2026-11-29 진기). 🔴 바꾸면 이용 안내 8항(TermsPage.tsx)도 같이 */
export const labelReadsLimit = (day: string, usual: number | null): number | null =>
  usual !== null && day === "2026-12-18" ? Math.max(usual, 60) : usual;

export const globalLimits = (day: string) =>
  GLOBAL_AI_LIMITS_BY_DAY[day] ?? { calls: GLOBAL_DAILY_AI_CALLS, costKrw: GLOBAL_DAILY_AI_COST_KRW };

export const globalUsagePath = (day: string) => `usage/_global/days/${day}`;

export type GlobalUsage = { aiCalls?: unknown; aiCostKrw?: unknown } | undefined;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** 한 번 더 불러도 되나 — 그날(서울 날짜) 횟수·금액 둘 다 상한 아래일 때만. day 를 꼭 받는다(빠뜨리면 컴파일이 막는다) */
export function globalBudgetOk(data: GlobalUsage, day: string): boolean {
  const limits = globalLimits(day);
  return num(data?.aiCalls) < limits.calls && num(data?.aiCostKrw) < limits.costKrw;
}

/** 전체 예산이 찼을 때 화면에 보낼 오류. reason limit — 성분표 화면(labelError.ts)은 서버 문구를 그대로 보여 준다 */
export function globalBudgetError(): HttpsError {
  return new HttpsError(
    "resource-exhausted",
    "오늘은 AI 읽기 요청이 많아 잠시 쉬어요. 내일 다시 해 주세요. 숫자는 직접 적어서 저장할 수 있어요.",
    { reason: "limit" },
  );
}
