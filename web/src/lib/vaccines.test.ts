import { describe, expect, it } from 'vitest'
import { findVaccine, nextDue } from '@shared/vaccines'
import { ageLabel, daysLeftLabel, doseFields, doseFormError, planLine } from './vaccines'

const ok = { vaccineId: 'dhpp', at: '2026-11-20', nextDue: '', memo: '' }
const today = '2026-11-25'

describe('예방접종 입력 검사', () => {
  it('정상 입력은 통과', () => {
    expect(doseFormError(ok, today)).toBe('')
    expect(doseFormError({ ...ok, at: today, nextDue: '2026-12-10', memo: '가'.repeat(100) }, today)).toBe('')
  })
  it('목록 밖 백신 · 빈 날짜 · 미래 날짜 · 없는 날 · 거꾸로 된 다음 날 · 긴 메모는 막는다', () => {
    expect(doseFormError({ ...ok, vaccineId: '' }, today)).toMatch(/백신/)
    expect(doseFormError({ ...ok, at: '' }, today)).toMatch(/맞은 날/)
    expect(doseFormError({ ...ok, at: '2026-11-26' }, today)).toMatch(/오늘까지/)
    expect(doseFormError({ ...ok, at: '2026-02-30' }, today)).toMatch(/맞은 날/)
    expect(doseFormError({ ...ok, nextDue: '2026-11-20' }, today)).toMatch(/뒤로/)
    expect(doseFormError({ ...ok, memo: '가'.repeat(101) }, today)).toMatch(/100자/)
  })
  it('빈 칸은 저장하지 않는다 · 메모는 앞뒤 공백을 뺀다', () => {
    expect(doseFields(ok)).toEqual({ vaccineId: 'dhpp', at: '2026-11-20' })
    expect(doseFields({ ...ok, nextDue: '2027-11-20', memo: '  ○○병원 ' })).toEqual({ vaccineId: 'dhpp', at: '2026-11-20', nextDue: '2027-11-20', memo: '○○병원' })
    expect(doseFields({ ...ok, memo: '   ' })).toEqual({ vaccineId: 'dhpp', at: '2026-11-20' })
  })
})

describe('나이 · 남은 날 글자', () => {
  it('26주 전은 주, 1살 전은 개월, 그 뒤는 살', () => {
    expect(ageLabel('2026-09', today)).toBe('생후 10주 무렵') // 생년월은 15일로 본다 (11/29 B13)
    expect(ageLabel('2026-03', today)).toBe('생후 8개월 무렵')
    expect(ageLabel('2022-03', today)).toBe('4살')
    expect(ageLabel('', today)).toBe('')
    expect(ageLabel('2027-01', today)).toBe('')
  })
  it('남은 날', () => {
    expect(daysLeftLabel(3)).toBe('3일 남음')
    expect(daysLeftLabel(0)).toBe('오늘')
    expect(daysLeftLabel(-2)).toBe('2일 지남')
  })
})

// 11/29 법·문구 점검 H3 — 「권장 시기」 대신 출처에 적힌 주령, 선택 백신은 날짜 없이
describe('다음 접종 한 줄', () => {
  const puppy = '2026-10'
  it('핵심 백신 · 기록 없음 · 1살 미만 → 출처에 적힌 첫 접종 주령 (남은 날 칸 없음)', () => {
    const dhpp = findVaccine('dhpp')!
    expect(planLine(dhpp, nextDue(dhpp, puppy, [], today))).toEqual({ text: '기록 없음 · 출처에 적힌 첫 접종 주령: 생후 6주 (2026-11-26 무렵)', countdown: false })
  })
  it('선택 백신 — 기록 없음이면 「맞힐지는 병원과 정해요」, 기록만 있으면 「다음 날짜는 병원과 정해요」, 병원 날짜면 그 날', () => {
    for (const id of ['lepto', 'kennel', 'influenza', 'corona']) {
      const v = findVaccine(id)!
      expect(planLine(v, nextDue(v, puppy, [], today))).toEqual({ text: '기록 없음 — 맞힐지는 병원과 정해요', countdown: false })
      expect(planLine(v, nextDue(v, puppy, [{ vaccineId: id, at: '2026-11-20' }], today))).toEqual({ text: '마지막 2026-11-20 · 다음 날짜는 병원과 정해요', countdown: false })
      expect(planLine(v, nextDue(v, puppy, [{ vaccineId: id, at: '2026-11-20', nextDue: '2026-12-04' }], today))).toEqual({ text: '마지막 2026-11-20 · 병원에서 정한 날 2026-12-04', countdown: true })
    }
  })
  it('계산한 날 · 계산 못 함 — 어디에도 「권장」이 없다', () => {
    const rabies = findVaccine('rabies')!
    expect(planLine(rabies, nextDue(rabies, '2020-03', [{ vaccineId: 'rabies', at: '2026-04-10' }], today))).toEqual({ text: '마지막 2026-04-10 · 추가 접종 주기로 계산 2027-04-10', countdown: true })
    expect(planLine(rabies, nextDue(rabies, '2020-03', [], today))).toEqual({ text: '기록 없음', countdown: false })
  })
})
