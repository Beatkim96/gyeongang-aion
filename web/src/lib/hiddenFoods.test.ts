import { describe, expect, it } from 'vitest'
import { idList, withoutHidden } from './hiddenFoods'

const foods = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

describe('withoutHidden', () => {
  it('숨긴 게 없으면 그대로', () => {
    expect(withoutHidden(foods, [], f => f.id)).toBe(foods)
  })
  it('숨긴 것만 빠지고 순서는 그대로', () => {
    expect(withoutHidden(foods, ['b'], f => f.id)).toEqual([{ id: 'a' }, { id: 'c' }])
  })
  it('전부 숨기면 빈 목록', () => {
    expect(withoutHidden(foods, ['a', 'b', 'c'], f => f.id)).toEqual([])
  })
  it('목록에 없는 id 를 숨겨도 아무 일 없음', () => {
    expect(withoutHidden(foods, ['zzz'], f => f.id)).toEqual(foods)
  })
})

describe('idList', () => {
  it('없거나 배열이 아니면 빈 배열', () => {
    expect(idList(undefined)).toEqual([])
    expect(idList('a')).toEqual([])
  })
  it('문자열만 남기고 같은 id 는 한 번만', () => {
    expect(idList(['a', 1, 'a', null, 'b'])).toEqual(['a', 'b'])
  })
})
