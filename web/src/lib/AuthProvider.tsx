// 로그인 상태를 앱 전체에 나눠주는 곳.
// Firebase 가 "지금 로그인한 사람"을 알려주면(onAuthStateChanged) 그걸 React 상태로 옮긴다.
// (Prom 뼈대 재사용. 차이: users 문서 모양이 견강하게 스펙 — displayName · dogs · createdAt)
//
// Firebase 는 여기서 바로 import 하지 않고 authRuntime 을 나중에 불러온다 (2026-10-13).
// 이유: 바로 import 하면 첫 화면이 Firebase 800KB 를 다 받을 때까지 빈 화면이라, 느린 폰에서 몇 초가 걸렸다.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import { AuthContext } from "./auth";
import { rememberSignedIn } from "./signedInHint";

type Runtime = typeof import("./authRuntime");
const loadRuntime = () => import("./authRuntime");

export default function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  // 다 받은 뒤엔 여기 들어 있다. 로그인 버튼은 이걸 「기다림 없이」 불러야 한다 —
  // 누른 순간과 팝업 사이에 기다림이 끼면 사파리가 팝업을 막는다.
  const runtime = useRef<Runtime | null>(null);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    loadRuntime().then((rt) => {
      if (gone) return;
      runtime.current = rt;
      // 구독 시작. 반환된 함수는 컴포넌트가 사라질 때 구독 해제용.
      stop = rt.watch((u) => {
        setUser(u);
        setLoading(false);
        rememberSignedIn(!!u);
        // 프로필 저장은 여기서. signIn() 안에서 하면 화면이 먼저 넘어가 버려서 실패를 못 본다.
        // 연결이 끊긴 채 열었으면(ensureUserDoc 은 서버에 묻는다) 연결이 돌아올 때 한 번 더 (2026-11-29 B1)
        if (u) rt.ensureUserDoc(u).catch((e) => {
          console.error("users 문서 저장 실패", e);
          window.addEventListener("online", () => void rt.ensureUserDoc(u).catch(() => undefined), { once: true });
        });
        // 알림을 켜 둔 기기면 토큰을 새로 받아 둔다 — 서버가 지운 토큰이 「켜짐」으로 남지 않게 (2026-11-29 점검 B5)
        if (u) void import("./push").then((m) => m.refreshPush(u.uid)).catch(() => undefined);
      });
    }).catch((e) => {
      // Firebase 를 못 받았다 (연결 끊김 등). 로그인 안 된 것으로 두면 소개 화면은 보이고, 로그인 버튼이 다시 시도한다.
      console.error("로그인 모듈을 불러오지 못함", e);
      if (!gone) setLoading(false);
    });
    return () => { gone = true; stop?.(); };
  }, []);

  function signIn() {
    if (runtime.current) return runtime.current.signIn();
    return loadRuntime().then((rt) => rt.signIn());
  }
  function signOut(to?: string) {
    if (runtime.current) return runtime.current.signOut(to);
    return loadRuntime().then((rt) => rt.signOut(to));
  }

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
