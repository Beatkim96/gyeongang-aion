import { describe, expect, it } from 'vitest'
import { shouldReload } from './offlineApp'

describe('늦게 온 새 페이지로 새로고침', () => {
  it('아직 안 눌렀고 처음이면 한다', () => expect(shouldReload({ touched: false, html: 'a', reloadedFor: null })).toBe(true))
  it('쓰는 중이면 안 한다 (적던 내용이 사라지지 않게)', () => expect(shouldReload({ touched: true, html: 'a', reloadedFor: null })).toBe(false))
  it('같은 페이지로 두 번은 안 한다 (계속 느릴 때 반복 방지)', () => expect(shouldReload({ touched: false, html: 'a', reloadedFor: 'a' })).toBe(false))
  it('그 뒤 또 새 배포가 나오면 한다', () => expect(shouldReload({ touched: false, html: 'b', reloadedFor: 'a' })).toBe(true))
})
