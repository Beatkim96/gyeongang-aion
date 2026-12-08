import { describe, expect, it } from 'vitest'
import { dayNumber, MAX_REROLL, MY_BREED_EVERY, pickDaily, tipTone, type DailyTip } from './dailyTip'

const items: DailyTip[] = Array.from({ length: 7 }, (_, i) => ({ id: `t${i}`, kind: 'tip', text: `글 ${i}` }))
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

describe('오늘의 한마디', () => {
  it('같은 날짜면 언제 불러도 같은 글', () => {
    expect(pickDaily(items, '2026-11-19')).toEqual(pickDaily(items, '2026-11-19'))
  })
  it('한 바퀴(글 개수만큼의 날) 안에서는 겹치지 않는다', () => {
    const start = addDays('2026-11-19', -(dayNumber('2026-11-19') % items.length)) // 바퀴 시작일
    const ids = Array.from({ length: items.length }, (_, i) => pickDaily(items, addDays(start, i))!.id)
    expect(new Set(ids).size).toBe(items.length)
  })
  it('이틀 연속 같은 글은 안 나온다 (바퀴 경계 포함, 1년치)', () => {
    let prev = ''
    for (let i = 0; i < 365; i++) {
      const id = pickDaily(items, addDays('2026-01-01', i))!.id
      expect(id).not.toBe(prev)
      prev = id
    }
  })
  it('계절 글은 그 달에만', () => {
    const list: DailyTip[] = [...items, { id: 'hot', kind: 'tip', text: '더위', season: 'summer' }]
    for (let i = 0; i < 31; i++) expect(pickDaily(list, addDays('2026-12-01', i))!.id).not.toBe('hot')
    const july = Array.from({ length: 31 }, (_, i) => pickDaily(list, addDays('2026-07-01', i))!.id)
    expect(july).toContain('hot')
  })
  it('내 견종 TMI 는 MY_BREED_EVERY 일마다, 나머지 날엔 안 겹친다', () => {
    const list: DailyTip[] = [...items, { id: 'm1', kind: 'tmi', text: '말티즈 1', breedId: 'maltese' }, { id: 'm2', kind: 'tmi', text: '말티즈 2', breedId: 'maltese' }]
    const days = Array.from({ length: 40 }, (_, i) => addDays('2026-11-01', i))
    const picks = days.map(d => pickDaily(list, d, 'maltese')!)
    days.forEach((d, i) => expect(picks[i].breedId === 'maltese').toBe(dayNumber(d) % MY_BREED_EVERY === 0))
    expect(new Set(picks.filter(p => p.breedId).map(p => p.id))).toEqual(new Set(['m1', 'm2'])) // 둘 다 번갈아
    for (let i = 1; i < picks.length; i++) expect(picks[i].id).not.toBe(picks[i - 1].id)
    // 견종이 없거나 그 견종 글이 없으면 원래대로
    expect(pickDaily(list, days[0], null)).toEqual(pickDaily(list, days[0]))
    expect(pickDaily(items, days[0], 'samoyed')).toEqual(pickDaily(items, days[0]))
  })
  it('말풍선 색은 하루 동안 고정, 파랑·노랑 둘 다 나오고 너무 오래 한 색만 이어지지 않는다', () => {
    expect(tipTone('2026-11-19')).toBe(tipTone('2026-11-19'))
    const tones = Array.from({ length: 365 }, (_, i) => tipTone(addDays('2026-01-01', i)))
    const butter = tones.filter(t => t === 'butter').length
    expect(butter).toBeGreaterThan(365 * 0.35)
    expect(butter).toBeLessThan(365 * 0.65)
    let run = 1, longest = 1
    for (let i = 1; i < tones.length; i++) { run = tones[i] === tones[i - 1] ? run + 1 : 1; longest = Math.max(longest, run) }
    expect(longest).toBeLessThanOrEqual(8)
  })
  it('새로고침: 오늘 글과 다르고, 하루 MAX_REROLL 번 안에서 서로 안 겹친다', () => {
    const base = pickDaily(items, '2026-11-19')!.id
    const rolls = Array.from({ length: MAX_REROLL }, (_, i) => pickDaily(items, '2026-11-19', null, i + 1)!.id)
    expect(rolls).not.toContain(base)
    expect(new Set(rolls).size).toBe(Math.min(MAX_REROLL, items.length - 1))
    expect(pickDaily(items, '2026-11-19', null, 2)).toEqual(pickDaily(items, '2026-11-19', null, 2)) // 같은 날 같은 횟수면 같은 글
  })
  it('글이 없으면 null', () => {
    expect(pickDaily([], '2026-11-19')).toBeNull()
  })
})
