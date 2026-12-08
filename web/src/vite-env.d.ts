/// <reference types="vite/client" />

// 화면이 읽는 빌드 환경변수 (web/.env.* — .gitignore 대상). 비어 있으면 그 기능은 꺼진 채로 빌드된다
interface ImportMetaEnv {
  readonly VITE_USE_EMULATOR?: string;
  /** App Check reCAPTCHA 사이트 키 (공개값). 비우면 App Check 꺼짐 — lib/appCheckMode.ts */
  readonly VITE_APPCHECK_SITE_KEY?: string;
  /** 'v3' 이면 reCAPTCHA v3, 그 외 Enterprise */
  readonly VITE_APPCHECK_PROVIDER?: string;
  /** 에뮬레이터에서만 쓰는 App Check 디버그 토큰 (콘솔에 등록한 값) */
  readonly VITE_APPCHECK_DEBUG_TOKEN?: string;
}
