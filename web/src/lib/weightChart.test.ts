import { describe, expect, it } from 'vitest'
import { weightChart } from './weightChart'

describe('weightChart', () => {
  it('기록이 없으면 빈 목록', () => {
    expect(weightChart([], 300, 100, 20)).toEqual([])
  })
  it('하나뿐이면 가운데', () => {
    expect(weightChart([8], 300, 100, 20)).toEqual([{ kg: 8, x: 150, y: 50 }])
  })
  it('모두 같으면 같은 높이(가운데)로 양 끝까지', () => {
    const out = weightChart([8, 8, 8], 300, 100, 20)
    expect(out.map(p => p.y)).toEqual([50, 50, 50])
    expect(out.map(p => p.x)).toEqual([20, 150, 280])
  })
  it('가장 무거운 값이 위(작은 y), 가벼운 값이 아래', () => {
    const out = weightChart([8, 10, 9], 300, 100, 20)
    expect(out[0].y).toBe(80)
    expect(out[1].y).toBe(20)
    expect(out[2].y).toBe(50)
  })
  it('작은 차이는 작게 — 세로 폭이 최소 가운데 값의 20%', () => {
    // 8.4 · 8.1 · 8.3: 가운데 8.25, 폭 1.65 → 0.3 kg 차이는 안쪽 높이 60 의 약 18%
    const out = weightChart([8.4, 8.1, 8.3], 300, 100, 20)
    expect(out[0].y - out[1].y).toBeCloseTo(-60 * 0.3 / 1.65, 5)
    expect(Math.min(...out.map(p => p.y))).toBeGreaterThan(40)
    expect(Math.max(...out.map(p => p.y))).toBeLessThan(60)
  })
})
