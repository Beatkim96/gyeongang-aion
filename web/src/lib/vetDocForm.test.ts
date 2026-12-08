import { describe, expect, it } from 'vitest'
import { emptyVetDocForm, extractedLines, fillFromRead, vetDocPayload } from './vetDocForm'

const base = emptyVetDocForm('2026-11-25')

describe('fillFromRead', () => {
  it('옮겨 적은 칸만 덮고, 서류에 없던 칸은 적어 둔 값을 그대로 둔다', () => {
    const typed = { ...base, clinic: '내가 적은 병원', notes: '내 메모' }
    const out = fillFromRead(typed, { date: '2026-11-20', clinic: null, extracted: { weightKg: 6.2, bodyCondition: '5/9' } })
    expect(out.date).toBe('2026-11-20')
    expect(out.clinic).toBe('내가 적은 병원')
    expect(out.weightKg).toBe('6.2')
    expect(out.bodyCondition).toBe('5/9')
    expect(out.notes).toBe('내 메모')
    expect(out.kind).toBe('검진 결과지')
  })
  it('날짜를 못 읽으면 원래 날짜', () => {
    expect(fillFromRead(base, { date: null, clinic: null, extracted: {} }).date).toBe('2026-11-25')
  })
})

describe('vetDocPayload', () => {
  it('빈 칸은 키를 빼고, 옮긴 항목이 없으면 extracted 도 없다', () => {
    expect(vetDocPayload(base)).toEqual({ ok: true, data: { kind: '검진 결과지', date: '2026-11-25' } })
  })
  it('적은 칸은 숫자·글자로 정리해서 담는다', () => {
    const r = vetDocPayload({ ...base, kind: '처방전', clinic: ' 튼튼 동물병원 ', weightKg: '6.2', dailyAmountG: '80', bodyCondition: '5/9', nextVisit: '2026-12-10', notes: ' 하루 두 번 ' })
    expect(r).toEqual({ ok: true, data: {
      kind: '처방전', date: '2026-11-25', clinic: '튼튼 동물병원',
      extracted: { weightKg: 6.2, dailyAmountG: 80, bodyCondition: '5/9', nextVisit: '2026-12-10', notes: '하루 두 번' },
    } })
  })
  it('적었는데 모양이 틀리면 버리지 않고 알려 준다', () => {
    expect(vetDocPayload({ ...base, date: '' }).ok).toBe(false)
    expect(vetDocPayload({ ...base, weightKg: '0' }).ok).toBe(false)
    expect(vetDocPayload({ ...base, weightKg: '120' }).ok).toBe(false)
    expect(vetDocPayload({ ...base, weightKg: 'abc' }).ok).toBe(false)
    expect(vetDocPayload({ ...base, dailyAmountG: '5001' }).ok).toBe(false)
    expect(vetDocPayload({ ...base, nextVisit: '12월' }).ok).toBe(false)
    expect(vetDocPayload({ ...base, kind: '소견서' as never }).ok).toBe(false)
  })
})

describe('extractedLines', () => {
  it('이름표만 붙여 적힌 그대로 — 해석하는 말은 없다', () => {
    const lines = extractedLines({ weightKg: 6.2, bodyCondition: '5/9', notes: '하루 두 번' })
    expect(lines).toEqual(['체중 6.2 kg', '신체충실지수 5/9', '메모 「하루 두 번」'])
    expect(lines.join(' ')).not.toMatch(/비만|정상|위험|좋|나쁘/)
    expect(extractedLines(undefined)).toEqual([])
  })
})
