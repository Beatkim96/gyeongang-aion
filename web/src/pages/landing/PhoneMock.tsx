// 랜딩의 폰 그림. 화면 캡처가 아니라 실제 부품을 작게 그린다 — 글자가 안 깨지고, 화면이 바뀌면 같이 바뀐다.
import type { ReactNode } from 'react'

export default function PhoneMock({ children, tilt = false }: { children: ReactNode; tilt?: boolean }) {
  return <div className={`phone ${tilt ? 'phone-tilt' : ''}`} aria-hidden="true"><div className="phone-notch" /><div className="phone-screen">{children}</div></div>
}
