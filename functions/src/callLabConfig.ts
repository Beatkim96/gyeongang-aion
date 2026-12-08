// AI 전화 실험실(callLab.ts)을 쓸 수 있는 사람 — 🔴 여기 한 곳. 비어 있으면 아무도 못 쓴다 (서버가 permission-denied).
// 화면(/lab/call)도 서버에 물어서(callLabAccess) 여기 없는 사람에겐 「없는 화면」으로 보인다.
//
// 넣는 법 (진기 — docs/superpowers/specs/2026-11-27-a5-booking-design.md 「허용 uid 설정」):
//   1. 운영 사이트에 내 Google 계정으로 로그인
//   2. Firebase 콘솔 → Authentication → 사용자 → 내 이메일 줄의 「사용자 UID」 복사
//   3. 아래 배열에 문자열로 넣고 커밋 → 함수 다시 배포 (callLabTurn · callLabAccess)
// 왜 환경변수(.env)가 아니라 상수인가: .env* 는 .gitignore 라 작업 폴더마다 따로 있고, 빠뜨리고 배포하면 조용히 꺼진다.
//   상수는 누가 언제 넣었는지 git 에 남는다. uid 는 비밀번호가 아니라서(이것만으로 로그인 못 함) 저장소에 있어도 된다.
//   🔴 다만 공개 저장소(gyeongang-aion) 정리본에는 빈 배열로 옮길 것.
export const CALL_LAB_UIDS: readonly string[] = [];

export function canUseCallLab(uid: string | undefined | null, allowed: readonly string[] = CALL_LAB_UIDS): boolean {
  return typeof uid === "string" && uid.length > 0 && allowed.includes(uid);
}
