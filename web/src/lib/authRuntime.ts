// 로그인에 필요한 Firebase 코드를 한 덩어리로 묶은 곳. AuthProvider 가 이 파일을 「나중에」 불러온다 —
// 그래야 첫 화면(소개)이 Firebase 를 기다리지 않고 바로 뜬다. (2026-10-13)
import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut, type User } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db, googleAuthProvider } from "../firebase";

export const watch = (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb);
export const signIn = async () => { await signInWithPopup(auth, googleAuthProvider); };
export const signOut = () => fbSignOut(auth);

/** users/{uid} 가 없으면 만든다 (규칙: 본인 문서만). 있으면 이름만 최신으로 — dogs 목록은 건드리지 않는다 */
export async function ensureUserDoc(user: User) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  const displayName = user.displayName ?? "이름 없음";
  if (snap.exists()) {
    await setDoc(ref, { displayName }, { merge: true });
  } else {
    await setDoc(ref, { displayName, dogs: [], createdAt: serverTimestamp() });
  }
}
