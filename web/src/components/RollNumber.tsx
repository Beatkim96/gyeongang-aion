// 넘버 롤링 (2026-12-05 연출) — 숫자가 바뀌면 예전 값에서 새 값까지 굴러간다. 오늘 먹은 열량 · 섭취율에만 쓴다.
// 글자만 바꾼다 (알림 영역이 아니라서 화면 읽기 프로그램이 중간 값을 읽어 주지 않는다). 움직임 줄이기 설정이면 바로 바뀐다.
import { useEffect, useRef, useState } from 'react'

const DURATION_MS = 500

/** fromZero: 처음 나타날 때도 0 에서 굴러 올라온다 (값을 다 불러온 뒤에야 그려지는 숫자용) */
export default function RollNumber({ value, fromZero = false }: { value: number; fromZero?: boolean }) {
  const [shown, setShown] = useState(fromZero ? 0 : value)
  const from = useRef(fromZero ? 0 : value)
  useEffect(() => {
    const start = from.current
    from.current = value
    if (start === value || typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(value); return }
    let frame = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / DURATION_MS)
      const eased = 1 - Math.pow(1 - p, 3) // 이즈 아웃 — 빨리 가다 천천히 멈춘다
      setShown(Math.round(start + (value - start) * eased))
      if (p < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <>{shown}</>
}
