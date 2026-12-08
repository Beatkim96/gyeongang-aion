import { describe, expect, it } from 'vitest'
import { parseAmount } from './amount'

describe('parseAmount (B9)', () => {
  it('쉼표는 소수점 — 「1,5」는 1.5 (15 가 아니다)', () => {
    expect(parseAmount('1,5')).toBe(1.5)
    expect(parseAmount(' 80 ')).toBe(80)
    expect(parseAmount('0.5')).toBe(0.5)
  })
  it('숫자가 아니면 NaN — 음수 · 지수 · 글자 · 빈 칸 · 쉼표 둘', () => {
    for (const bad of ['', '-5', '1e3', 'abc', '.', '1,000,5', '1 2']) expect(Number.isNaN(parseAmount(bad))).toBe(true)
  })
})
