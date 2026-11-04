// 화면을 그리다 죽어도 흰 화면 대신 안내를 보여준다.
import { Component, type ReactNode } from 'react'
import { friendlyError } from '../lib/errors'

export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown }
  static getDerivedStateFromError(error: unknown) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    // 코드가 죽으며 낸 영어 문장은 사용자에게 뜻이 없다 — 한국어로 바뀐 것만 보여준다
    const said = friendlyError(this.state.error)
    const message = /[가-힣]/.test(said) ? said : '새로고침하면 대부분 다시 돼요. 계속 그러면 문의로 알려 주세요.'
    return (
      <div className="gate">
        <div className="card gate-card" role="alert">
          <h1>화면을 그리다 문제가 생겼어요</h1>
          <p className="muted">{message}</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>새로고침</button>
          <a className="btn btn-secondary" href="/today">오늘로 돌아가기</a>
        </div>
      </div>
    )
  }
}
