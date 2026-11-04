// 없는 주소로 들어왔을 때.
import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="gate">
      <div className="card gate-card">
        <h1>페이지를 찾을 수 없어요</h1>
        <p className="muted">주소가 바뀌었거나 잘못 들어온 것 같아요.</p>
        <Link className="btn btn-primary" to="/">처음으로</Link>
      </div>
    </div>
  )
}
