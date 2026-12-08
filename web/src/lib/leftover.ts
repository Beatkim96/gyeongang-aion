// 지우기 버튼을 누구에게 보이나 (2026-11-29 보안 점검 M2) — 규칙 firestore.rules·storage.rules 의 leaverByManager 와 같은 선.
//  · 내가 남긴 것: 언제나 (고치기도)
//  · 남이 남긴 것: 그 사람이 가족에서 빠졌고 내가 관리자(members[0])일 때만 — 지우기만, 고치기는 없다
// 전엔 올린 사람이 빠지면 체중·산책·접종·병원 서류를 아무도 못 지웠다 (처리방침 3번과 어긋남)
export function canDeleteEntry(by: string, me: string | undefined, members: readonly string[]): boolean {
  if (!me) return false
  if (by === me) return true
  return members[0] === me && !members.includes(by)
}
