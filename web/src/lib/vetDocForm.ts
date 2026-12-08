// 병원 기록 입력 폼 (2026-11-25) — 순수 함수라 시험하기 쉽다. 저장 모양·범위는 shared/vetDocs.ts · firestore.rules 와 같게.
// 옮겨 적기(readVetDoc) 결과는 「빈칸 채우기」 용 — 사용자가 확인하고 고친 값만 저장한다.
import { cleanClinic, cleanVetDocExtracted, isYmd, VET_DOC_KINDS, type VetDocExtracted, type VetDocKind, type VetDocRead } from '@shared/vetDocs'
import { validWeightKg } from './weights'

export type VetDocForm = {
  kind: VetDocKind
  date: string
  clinic: string
  weightKg: string
  bodyCondition: string
  prescriptionFood: string
  dailyAmountG: string
  nextVisit: string
  notes: string
}

export function emptyVetDocForm(today: string): VetDocForm {
  return { kind: '검진 결과지', date: today, clinic: '', weightKg: '', bodyCondition: '', prescriptionFood: '', dailyAmountG: '', nextVisit: '', notes: '' }
}

/** 옮겨 적은 값이 있는 칸만 덮는다 — 서류에 없던 칸은 사용자가 적어 둔 값을 그대로 둔다 */
export function fillFromRead(form: VetDocForm, read: Pick<VetDocRead, 'date' | 'clinic' | 'extracted'>): VetDocForm {
  const e = read.extracted
  const s = (v: string | number | undefined, keep: string) => v == null ? keep : String(v)
  return {
    ...form,
    date: read.date ?? form.date,
    clinic: read.clinic ?? form.clinic,
    weightKg: s(e.weightKg, form.weightKg),
    bodyCondition: s(e.bodyCondition, form.bodyCondition),
    prescriptionFood: s(e.prescriptionFood, form.prescriptionFood),
    dailyAmountG: s(e.dailyAmountG, form.dailyAmountG),
    nextVisit: s(e.nextVisit, form.nextVisit),
    notes: s(e.notes, form.notes),
  }
}

export type VetDocPayload = { kind: VetDocKind; date: string; clinic?: string; extracted?: VetDocExtracted }

/**
 * 폼 → 저장할 값. 적었는데 모양이 틀린 칸은 조용히 버리지 않고 오류로 알린다 (규칙에 막히기 전에).
 * 빈 칸은 키 자체를 뺀다 — 규칙이 빈 글자를 받지 않는다
 */
export function vetDocPayload(form: VetDocForm): { ok: true; data: VetDocPayload } | { ok: false; error: string } {
  if (!VET_DOC_KINDS.includes(form.kind)) return { ok: false, error: '종류를 골라 주세요.' }
  if (!isYmd(form.date)) return { ok: false, error: '서류 날짜를 입력해 주세요.' }
  const num = (v: string) => v.trim() === '' ? undefined : Number(v)
  const weightKg = num(form.weightKg)
  if (weightKg !== undefined && !validWeightKg(weightKg)) return { ok: false, error: '체중은 0보다 크고 120 kg 보다 작게 입력해 주세요.' }
  const dailyAmountG = num(form.dailyAmountG)
  if (dailyAmountG !== undefined && !(Number.isFinite(dailyAmountG) && dailyAmountG > 0 && dailyAmountG <= 5000)) return { ok: false, error: '하루 급여량은 0보다 크고 5000 g 이하로 입력해 주세요.' }
  if (form.nextVisit.trim() && !isYmd(form.nextVisit.trim())) return { ok: false, error: '다음 방문일을 날짜로 입력해 주세요.' }
  const extracted = cleanVetDocExtracted({
    weightKg, dailyAmountG,
    bodyCondition: form.bodyCondition, prescriptionFood: form.prescriptionFood, nextVisit: form.nextVisit.trim(), notes: form.notes,
  })
  const clinic = cleanClinic(form.clinic)
  return {
    ok: true,
    data: {
      kind: form.kind, date: form.date,
      ...(clinic ? { clinic } : {}),
      ...(Object.keys(extracted).length ? { extracted } : {}),
    },
  }
}

/** 목록 한 줄에 보여 줄 옮긴 항목 — 적힌 그대로, 해석 없이 이름표만 붙인다 */
export function extractedLines(e: VetDocExtracted | undefined): string[] {
  if (!e) return []
  return [
    e.weightKg != null && `체중 ${e.weightKg} kg`,
    e.bodyCondition && `신체충실지수 ${e.bodyCondition}`,
    e.prescriptionFood && `처방 사료 ${e.prescriptionFood}`,
    e.dailyAmountG != null && `하루 급여량 ${e.dailyAmountG} g`,
    e.nextVisit && `다음 방문 ${e.nextVisit}`,
    e.notes && `메모 「${e.notes}」`,
  ].filter((x): x is string => typeof x === 'string')
}
