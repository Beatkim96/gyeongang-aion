// App Check 를 어떻게 켤지 고르는 규칙 (2026-11-26) — 실제 초기화는 src/firebase.ts. 켜는 순서는 docs/ops/2026-11-26_AppCheck_CSP.md
//
// - 사이트 키(VITE_APPCHECK_SITE_KEY)가 비어 있으면 꺼짐 → 지금 배포본·e2e 는 아무것도 안 바뀐다
// - 에뮬레이터(VITE_USE_EMULATOR=1)에서는 reCAPTCHA 대신 디버그 토큰. 콘솔에 등록한 토큰(VITE_APPCHECK_DEBUG_TOKEN)이 있으면 그걸,
//   없으면 true → SDK 가 브라우저 콘솔에 새 토큰을 찍어 준다 (그걸 콘솔 「디버그 토큰 관리」에 등록)
// - 공급자는 reCAPTCHA Enterprise 가 기본. v3 키를 받았으면 VITE_APPCHECK_PROVIDER=v3
export type AppCheckEnv = {
  VITE_APPCHECK_SITE_KEY?: string;
  VITE_APPCHECK_PROVIDER?: string;
  VITE_APPCHECK_DEBUG_TOKEN?: string;
  VITE_USE_EMULATOR?: string;
};

export type AppCheckMode =
  | { on: false }
  | { on: true; siteKey: string; provider: 'enterprise' | 'v3'; debugToken: string | true | null };

export function appCheckMode(env: AppCheckEnv): AppCheckMode {
  const siteKey = (env.VITE_APPCHECK_SITE_KEY ?? '').trim();
  if (!siteKey) return { on: false };
  const provider = (env.VITE_APPCHECK_PROVIDER ?? '').trim().toLowerCase() === 'v3' ? 'v3' : 'enterprise';
  const emulator = env.VITE_USE_EMULATOR === '1';
  const token = (env.VITE_APPCHECK_DEBUG_TOKEN ?? '').trim();
  return { on: true, siteKey, provider, debugToken: emulator ? (token || true) : null };
}
