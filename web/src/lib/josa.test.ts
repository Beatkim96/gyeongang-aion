import { describe, expect, it } from 'vitest'
import { copula, hasFinalConsonant, topic } from './josa'

describe('copula', () => {
  it('받침 없으면 예요, 있으면 이에요', () => {
    expect(copula('보호자')).toBe('예요')
    expect(copula('진기')).toBe('예요')
    expect(copula('보람')).toBe('이에요')
    expect(copula('처음 등록한 가족')).toBe('이에요')
  })
  it('한글이 아니거나 비어 있으면 이에요로 둔다', () => {
    expect(copula('JK96 Hello_')).toBe('이에요')
    expect(copula('')).toBe('이에요')
    expect(copula('민지 ')).toBe('예요') // 뒤 공백은 무시
    expect(hasFinalConsonant('abc')).toBeNull()
  })
})

describe('topic', () => {
  it('받침 있으면 은, 없으면 는', () => {
    expect(topic('테스트견')).toBe('은')
    expect(topic('뽀삐')).toBe('는')
    expect(topic('Max')).toBe('는')
  })
})
