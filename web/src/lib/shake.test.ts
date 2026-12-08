import { describe, expect, it } from 'vitest'
import { directionalRatio, SHAKE_RATIO_BELOW } from './shake'

// 결정적인 무늬 — 체크무늬(모든 방향에 가장자리)와 가로로 번진 것(세로 줄무늬만 남음)
function image(w: number, h: number, f: (x: number, y: number) => number) {
  const g = new Uint8ClampedArray(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = f(x, y)
  return g
}

describe('흔들림 감지', () => {
  it('고른 무늬(글자처럼 여러 방향 가장자리)는 기준보다 높다', () => {
    const g = image(80, 80, (x, y) => ((Math.floor(x / 4) + Math.floor(y / 4)) % 2) * 200)
    expect(directionalRatio(g, 80, 80)).toBeGreaterThan(SHAKE_RATIO_BELOW)
  })
  it('한 방향으로만 가장자리가 남으면(가로로 흔들림) 기준보다 낮다', () => {
    const g = image(80, 80, (_x, y) => (Math.floor(y / 4) % 2) * 200) // 가로 줄무늬 = 세로 방향 변화만
    expect(directionalRatio(g, 80, 80)).toBeLessThan(SHAKE_RATIO_BELOW)
  })
  it('밋밋한 사진·너무 작은 사진은 흔들림으로 보지 않는다', () => {
    expect(directionalRatio(image(10, 10, () => 128), 10, 10)).toBe(1)
    expect(directionalRatio([0, 0], 2, 1)).toBe(1)
  })
})
