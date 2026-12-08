// App Check 강제 여부 (2026-11-26) — 기본은 꺼짐. 켜는 순서는 docs/ops/2026-11-26_AppCheck_CSP.md
//
// 왜 설정값인가: 웹에 App Check 를 붙이고 콘솔 「측정항목」에서 정상 요청이 대부분 토큰을 달고 오는지 며칠 본 뒤에 켜야 한다.
// 바로 켜면 토큰 없는 요청(옛 화면을 연 채로 있는 사람, 사이트 키 등록 전 배포본)이 전부 실패한다.
// 켜는 법: functions/.env 에 APP_CHECK_ENFORCE=true 를 적고 함수만 다시 배포 (.env 는 .gitignore 대상 — 커밋 안 됨)
//   firebase-functions 는 배포할 때 functions/.env 를 읽어 함수 정의(enforceAppCheck)에 넣는다. 운영 중에 바꾸려면 재배포
export function appCheckEnforced(raw: string | undefined): boolean {
  return typeof raw === "string" && raw.trim().toLowerCase() === "true";
}

export const APP_CHECK_ENFORCE = appCheckEnforced(process.env.APP_CHECK_ENFORCE);
