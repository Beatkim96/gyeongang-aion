import { describe, expect, it } from 'vitest'
import { markPromptDone, readPromptDone, reminderSetupPath, shouldShowPrompt } from './reminderPrompt'

const memStore = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v) } }
}
const base = { justRecorded: true, dogId: 'd1', recordCount: 1, hasReminder: false, done: [] as string[] }

describe('shouldShowPrompt', () => {
  it('첫 기록 · 알림 없음 · 안 닫음 → 보인다', () => { expect(shouldShowPrompt(base)).toBe(true) })
  it('방금 기록한 게 아니면 안 보인다', () => { expect(shouldShowPrompt({ ...base, justRecorded: false })).toBe(false) })
  it('두 번째 기록부터는 안 보인다', () => { expect(shouldShowPrompt({ ...base, recordCount: 2 })).toBe(false) })
  it('기록 0개(지웠거나 아직 안 들어옴)면 안 보인다', () => { expect(shouldShowPrompt({ ...base, recordCount: 0 })).toBe(false) })
  it('알림이 이미 있으면 안 보인다', () => { expect(shouldShowPrompt({ ...base, hasReminder: true })).toBe(false) })
  it('읽는 중(undefined)이면 안 보인다', () => {
    expect(shouldShowPrompt({ ...base, recordCount: undefined })).toBe(false)
    expect(shouldShowPrompt({ ...base, hasReminder: undefined })).toBe(false)
  })
  it('이 기기에서 닫은 강아지면 안 보인다 — 다른 강아지는 보인다', () => {
    expect(shouldShowPrompt({ ...base, done: ['d1'] })).toBe(false)
    expect(shouldShowPrompt({ ...base, done: ['d2'] })).toBe(true)
  })
  it('강아지 id 가 비면 안 보인다', () => { expect(shouldShowPrompt({ ...base, dogId: '' })).toBe(false) })
})

describe('닫음 기억', () => {
  it('강아지마다 따로, 겹치지 않게', () => {
    const s = memStore()
    markPromptDone('a', s); markPromptDone('b', s); markPromptDone('a', s)
    expect(readPromptDone(s).filter(x => x === 'a' || x === 'b').sort()).toEqual(['a', 'b'])
  })
  it('깨진 값이 저장돼 있어도 터지지 않는다', () => {
    const s = memStore(); s.setItem('reminderPromptDone', '{not json')
    expect(() => readPromptDone(s)).not.toThrow()
  })
  it('저장이 막힌 브라우저(null)여도 이 화면에서는 기억한다', () => {
    markPromptDone('z', null)
    expect(readPromptDone(null)).toContain('z')
  })
})

it('설정하러 가는 주소', () => { expect(reminderSetupPath('d 1')).toBe('/dogs/d%201/alerts?open=1') })
