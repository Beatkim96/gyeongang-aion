// 홈 화면에 추가 안내 (2026-10-28 기능 3차 1) — 「우리 강아지」 아래와 도움말에만. 매 화면에 띄우지 않는다.
import { useInstall } from '../lib/pwa'
import { Button, Card } from './ui'

export const IOS_INSTALL_TEXT = '사파리 아래쪽 공유 버튼을 누른 뒤 「홈 화면에 추가」를 고르세요.'

export default function InstallHint({ heading = true }: { heading?: boolean }) {
  const { mode, install } = useInstall()
  if (mode === 'hidden') return null
  const body = <div className="stack" style={{ gap: 8 }} role="group" aria-label="홈 화면에 추가">
    {heading && <><h2>홈 화면에 추가</h2>
    <p className="muted small">홈 화면에 추가하면 홈 화면에서 바로 열 수 있어요.</p></>}
    {mode === 'button'
      ? <Button variant="secondary" block onClick={() => void install()}>홈 화면에 추가</Button>
      : <p className="small">{IOS_INSTALL_TEXT}</p>}
  </div>
  return heading ? <Card>{body}</Card> : body
}
