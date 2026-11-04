// 화면 전체가 아직 없을 때 (화면 조각을 받는 중 · 로그인 확인 중).
// 0.4초 안에 끝나면 아무것도 안 보인다 — 순간 깜빡이는 「불러오는 중」이 더 거슬려서. 길어질 때만 나타난다.
export default function PageLoading() {
  return <div className="gate page-loading" role="status"><p className="muted">불러오는 중…</p></div>
}
