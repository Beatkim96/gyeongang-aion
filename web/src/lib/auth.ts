// 로그인 상태를 읽는 쪽. 화면들은 useAuth() 만 쓰면 되고 Firebase 를 직접 만질 필요가 없다.
// 상태를 만드는 쪽은 AuthProvider.tsx — 파일을 나눈 이유는 Vite 의 즉시 새로고침(Fast Refresh)이
// "컴포넌트만 내보내는 파일"에서만 제대로 동작해서.
// (Prom(로그원) 에서 진기가 쓴 뼈대를 그대로 가져옴, 2026-10-05)
import { createContext, useContext } from "react";
import type { User } from "firebase/auth";

export type AuthState = {
  user: User | null;
  /** 첫 확인이 끝나기 전. 이때 "로그인 안 됨"으로 판단하면 새로고침마다 로그인 화면으로 튕긴다 */
  loading: boolean;
  signIn: () => Promise<void>;
  /** to: 로그아웃 뒤 갈 주소 (기본 /login — 탈퇴 뒤엔 소개 화면) */
  signOut: (to?: string) => Promise<void>;
};

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth 는 AuthProvider 안에서만 쓸 수 있다");
  return ctx;
}
