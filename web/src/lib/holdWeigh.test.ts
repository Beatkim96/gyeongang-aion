import { describe, expect, it } from 'vitest'
import { holdWeigh } from './holdWeigh'

describe('holdWeigh', () => {
  it('안고 잰 무게 − 내 무게', () => {
    expect(holdWeigh('65.3', '60.8')).toEqual({ ok: true, kg: 4.5 })
  })
  it('부동소수 오차 없이 0.01 kg 로', () => {
    expect(holdWeigh('70.1', '65.2')).toEqual({ ok: true, kg: 4.9 })
  })
  it('빈칸·0·숫자 아님은 empty', () => {
    expect(holdWeigh('', '60')).toEqual({ ok: false, reason: 'empty' })
    expect(holdWeigh('60', '0')).toEqual({ ok: false, reason: 'empty' })
    expect(holdWeigh('abc', '60')).toEqual({ ok: false, reason: 'empty' })
  })
  it('안고 잰 값이 같거나 작으면 notBigger', () => {
    expect(holdWeigh('60', '60')).toEqual({ ok: false, reason: 'notBigger' })
    expect(holdWeigh('59', '60')).toEqual({ ok: false, reason: 'notBigger' })
  })
  it('체중 칸 범위(120 미만)를 넘으면 tooBig', () => {
    expect(holdWeigh('200', '70')).toEqual({ ok: false, reason: 'tooBig' })
  })
})
