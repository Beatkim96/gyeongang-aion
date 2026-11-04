// 「지난번에 로그인돼 있었나」만 기억한다 (이 브라우저에만, 값은 "1" 하나 — 계정 정보는 없다).
// 쓰는 곳: 첫 화면. 로그인 확인이 끝나기 전에 소개를 보여줄지(처음 온 사람) 기다릴지(쓰던 사람) 정한다.
const KEY = "gyeongang-signed-in";

export function rememberSignedIn(yes: boolean) {
  try { if (yes) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* 저장소를 못 써도 동작은 같다 */ }
}

export function wasSignedIn(): boolean {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}
