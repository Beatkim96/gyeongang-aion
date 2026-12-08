// 로그인에 필요한 Firebase 코드를 한 덩어리로 묶은 곳. AuthProvider 가 이 파일을 「나중에」 불러온다 —
// 그래야 첫 화면(소개)이 Firebase 를 기다리지 않고 바로 뜬다. (2026-10-13)
import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut, type User } from "firebase/auth";
import { doc, getDocFromServer, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, clearLocalCache, db, googleAuthProvider, pendingWritesDone } from "../firebase";
import { forgetPushOnSignOut } from "./push";

// 이 탭에서 누른 로그아웃은 signOut 이 정리한다. 다른 탭에서 로그아웃했으면 이 탭도 캐시를 놓아야(멈춰야) 지워진다 (2026-11-29 B1)
let leaving = false;
/** 캐시를 지우고 옮긴다. 지우기가 3초 넘게 걸리면 먼저 옮긴다 — 못 지운 캐시는 다음에 열 때 지운다 (firebase.ts) */
async function clearThenGo(to: string) {
  await Promise.race([clearLocalCache(), new Promise((resolve) => setTimeout(resolve, 3000))]);
  window.location.replace(to);
}
export const watch = (cb: (u: User | null) => void) => {
  let had = false;
  return onAuthStateChanged(auth, (u) => {
    // 로그아웃은 화면에 알리지 않고(cb 안 부름) 정리가 끝난 뒤 페이지를 한 번만 옮긴다. 먼저 알리면 화면이 로그인으로 갔다가
    // 정리 뒤 또 새로고침돼서, 그 사이에 누른 로그인 팝업이 끊겼다
    if (!u && had) {
      if (!leaving) { leaving = true; void clearThenGo("/login"); }
      return;
    }
    if (u) had = true;
    cb(u);
  });
};
export const UNSENT_CONFIRM = "아직 올라가지 않은 기록이 있어요. 지금 로그아웃하면 그 기록은 사라져요. 로그아웃할까요?";
export const signIn = async () => { await signInWithPopup(auth, googleAuthProvider); };
/** 로그아웃 — 순서가 중요하다: ① 안 올라간 기록이 있으면 묻기(취소하면 아무것도 안 바뀜) ② 이 기기 알림 토큰 지우기
 *  (2026-11-29 L5. 로그인이 풀리거나 캐시를 멈춘 뒤엔 못 지운다) ③ 로그아웃 ④ 이 브라우저의 Firestore 캐시 지우기 (B1) */
export const signOut = async (to = "/login") => {
  // 탈퇴("/")는 이미 다 지운 뒤라 묻지 않는다
  if (to === "/login" && !(await pendingWritesDone()) && !window.confirm(UNSENT_CONFIRM)) return;
  const uid = auth.currentUser?.uid;
  if (uid) await forgetPushOnSignOut(uid);
  leaving = true;
  try { await fbSignOut(auth); } catch (e) { leaving = false; throw e; }
  await clearThenGo(to);
};

/** users/{uid} 가 없으면 만든다 (규칙: 본인 문서만). 있으면 이름만 최신으로 — dogs 목록은 건드리지 않는다 */
export async function ensureUserDoc(user: User) {
  const ref = doc(db, "users", user.uid);
  // 서버에 물어본다 — 오프라인 캐시가 「없음」이라고 해도 믿으면 dogs: [] 로 덮어써 강아지 목록이 지워진다 (2026-11-29 B1).
  // 연결이 끊겼으면 여기서 실패하고(로그만), 다음에 열 때 다시 한다
  const snap = await getDocFromServer(ref);
  const displayName = (user.displayName ?? "이름 없음").slice(0, 200); // 규칙 상한 200자 (2026-11-29 M4)
  if (snap.exists()) {
    await setDoc(ref, { displayName }, { merge: true });
  } else {
    await setDoc(ref, { displayName, dogs: [], createdAt: serverTimestamp() });
  }
}
