// 전화망 어댑터 자리 (A5-2 · 2026-11-27) — 🔴 지금은 미구현 · 꺼짐. 실제 전화를 거는 코드는 없다.
// AI 전화 실험실(callLab.ts)은 글자로만 대화한다. 나중에 Twilio 같은 전화망을 붙일 때 이 인터페이스를 구현한다.
// 붙이기 전에 끝내야 할 것 (설계 docs/superpowers/specs/2026-11-27-a5-booking-design.md 「법적 확인 목록」):
//   통신비밀보호법(녹음은 대화 당사자 고지·동의) · 첫 마디 AI 고지 · 병원 쪽 사전 동의(제휴 병원만) · 개인정보(음성 = 새 저장 항목 → 처리방침)
// 구현해도 TELEPHONY_ENABLED 를 코드로 바꾸고 다시 배포해야만 켜진다 — 콘솔·환경변수로 몰래 켜지지 않게 일부러 상수.

/** 한 통의 통화 상태 */
export type CallState = "idle" | "dialing" | "connected" | "ended" | "failed";

/** 전화망에서 올라오는 사건 — 상대가 한 말(음성 인식 결과), 끊김 등 */
export type TelephonyEvent =
  | { type: "connected"; callId: string }
  | { type: "heard"; callId: string; text: string; final: boolean }
  | { type: "ended"; callId: string; reason: "hangup" | "timeout" | "error" };

/** 전화망 하나가 해 줘야 하는 것. callLab 의 대화 엔진은 이 모양만 안다 */
export interface TelephonyAdapter {
  readonly name: string;
  /** 병원 번호로 건다. 번호는 보호자가 고른 병원의 공개 번호만 (우리가 병원을 골라 주지 않는다) */
  dial(params: { to: string; sessionId: string }): Promise<{ callId: string }>;
  /** AI 상담원의 한 마디를 음성으로 말한다 */
  say(callId: string, text: string): Promise<void>;
  /** 끊는다 */
  hangUp(callId: string): Promise<void>;
  /** 상대 말·끊김을 받는다. 돌려받은 함수로 구독 해제 */
  onEvent(handler: (e: TelephonyEvent) => void): () => void;
}

/** 🔴 꺼짐. true 로 바꾸는 건 법적 확인 목록을 다 끝내고 진기가 정한 뒤 */
export const TELEPHONY_ENABLED = false as const;

/** 지금 쓸 수 있는 전화망 — 없다. 부르는 쪽은 null 이면 글자 대화(실험실)만 한다 */
export function getTelephonyAdapter(): TelephonyAdapter | null {
  if (!TELEPHONY_ENABLED) return null;
  return null; // 구현 자리 — 예: new TwilioAdapter(...)
}
