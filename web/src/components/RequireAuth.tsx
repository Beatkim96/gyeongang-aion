// 로그인해야 보이는 화면들을 감싼다. 안 돼 있으면 /login 으로 보내되,
// 원래 가려던 주소를 같이 넘겨서 로그인 뒤에 그리로 돌아오게 한다. (Prom 뼈대 재사용)
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import PageLoading from "./PageLoading";

export default function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoading />; // 첫 확인 중 — 금방 끝나면 안 보이고, 길어지면 「불러오는 중」이 뜬다
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}
