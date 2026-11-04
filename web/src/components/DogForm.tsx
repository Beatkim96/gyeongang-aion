// 강아지 정보 입력 폼 — 등록(DogRegistration)과 수정(DogEditPage)이 같이 쓴다.
// 입력칸의 name 속성과 라벨은 자동 시험(registerDog)이 쓰므로 바꾸지 않는다.
import { useState, type FormEvent, type ReactNode } from 'react'
import { ageMonths } from '@shared/nutrition'
import { BREEDS, findBreed } from '@shared/breeds'
import { Button, ErrorText, Field } from './ui'

export type DogSexValue = '' | 'male' | 'female'
/** expectedAdultKg: number = 저장 · null = 칸이 보이는데 비움(지움) · undefined = 칸이 안 보임(12개월 이상 — 바꾸지 않음) */
export type DogValues = { name: string; weightKg: number; birthYm: string; neutered: boolean; walkMinPerDay: number; breed: string; sex: DogSexValue; expectedAdultKg?: number | null }

export const DOG_FORM_ERROR = '이름·체중·생년월·산책 시간을 확인해 주세요. 2세 미만이면 견종도 필요해요. 다 컸을 때 체중은 0.5~100 kg 이에요.'
/** 「다 크면 몇 kg?」 칸은 생후 12개월 미만일 때만 (2026-10-30 기능 4차 C) */
export const EXPECTED_ADULT_UNTIL_MONTHS = 12

export default function DogForm({ initial, disabled, busy, error, submitLabel, validate = true, onSubmit, children }: {
  initial?: Partial<DogValues>
  /** 입력칸을 잠글 때 (등록 뒤 목록 연결만 다시 시도하는 중) */
  disabled?: boolean
  busy?: boolean
  error?: string
  submitLabel: string
  /** false 면 검사 없이 넘긴다 — 등록 뒤 목록 연결 재시도에서는 이미 저장된 값을 다시 검사하지 않는다 */
  validate?: boolean
  onSubmit: (values: DogValues) => void
  /** 오류 줄과 저장 버튼 사이에 끼울 안내 */
  children?: ReactNode
}) {
  const [birthYm, setBirthYm] = useState(initial?.birthYm ?? '')
  const [invalid, setInvalid] = useState(false)
  const [todayYm] = useState(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).format(new Date()))
  const breedRequired = !!birthYm && ageMonths(birthYm) < 24
  const showAdult = !!birthYm && ageMonths(birthYm) < EXPECTED_ADULT_UNTIL_MONTHS
  // 견종을 고르면 그 견종의 보통 성체 체중을 기본값으로 — 사용자가 직접 적은 뒤에는 덮어쓰지 않는다
  const [adultKg, setAdultKg] = useState(initial?.expectedAdultKg != null ? String(initial.expectedAdultKg) : '')
  const [adultTouched, setAdultTouched] = useState(initial?.expectedAdultKg != null)
  function changeBreed(value: string) {
    const b = findBreed(value)
    if (b && b.adultKgTypical != null && !adultTouched) setAdultKg(String(b.adultKgTypical))
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const values: DogValues = {
      name: String(form.get('name') ?? '').trim(),
      weightKg: Number(form.get('weightKg')),
      birthYm,
      neutered: form.get('neutered') === 'on',
      walkMinPerDay: Number(form.get('walkMinPerDay')),
      breed: String(form.get('breed') ?? '').trim(),
      sex: form.get('sex') === 'male' ? 'male' : form.get('sex') === 'female' ? 'female' : '',
      expectedAdultKg: showAdult ? (adultKg.trim() === '' ? null : Number(adultKg)) : undefined,
    }
    const adultOk = values.expectedAdultKg == null || (Number.isFinite(values.expectedAdultKg) && values.expectedAdultKg >= 0.5 && values.expectedAdultKg <= 100)
    const ok = adultOk && !!values.name && Number.isFinite(values.weightKg) && values.weightKg > 0 && values.weightKg < 120
      && Number.isFinite(values.walkMinPerDay) && values.walkMinPerDay >= 0
      && /^\d{4}-\d{2}$/.test(birthYm) && birthYm <= todayYm && !(breedRequired && !values.breed)
    if (validate && !ok) { setInvalid(true); return }
    setInvalid(false)
    onSubmit(values)
  }
  return <form className="stack" onSubmit={submit}>
    <fieldset className="stack" disabled={busy || disabled} style={{ border: 0, padding: 0, margin: 0 }}>
      <Field label="이름"><input name="name" required maxLength={20} defaultValue={initial?.name} /></Field>
      <Field label="체중 (kg)" hint="안고 잰 뒤 본인 몸무게를 빼세요"><input name="weightKg" type="number" inputMode="decimal" required min="0.01" max="119.99" step="any" defaultValue={initial?.weightKg} /></Field>
      <Field label="생년월"><input name="birthYm" type="month" required max={todayYm} value={birthYm} onChange={e => setBirthYm(e.target.value)} /></Field>
      <label className="check"><input name="neutered" type="checkbox" defaultChecked={initial?.neutered} />중성화했어요</label>
      <Field label="하루 산책 시간 (분)"><input name="walkMinPerDay" type="number" inputMode="numeric" required min="0" step="any" defaultValue={initial?.walkMinPerDay} /></Field>
      {/* 견종: 목록에서 검색해 고르거나(datalist) 목록에 없으면 그대로 적는다 — name="breed" 는 자동 시험이 쓴다 */}
      <Field label={`견종 ${breedRequired ? '(2세 미만 필수)' : '(선택)'}`} hint="적기 시작하면 목록이 떠요. 목록에 없으면 그대로 적어 주세요"><input name="breed" list="breed-list" autoComplete="off" required={breedRequired} defaultValue={initial?.breed} onChange={e => changeBreed(e.target.value)} /></Field>
      <datalist id="breed-list">{BREEDS.map(b => <option key={b.id} value={b.nameKo}>{b.nameEn}</option>)}</datalist>
      {showAdult && <Field label="다 크면 몇 kg? (선택)" hint="강아지 하루 권장 열량을 국내 영양표준의 성장식으로 계산하는 데 써요. 견종을 고르면 그 견종의 보통 체중이 들어가요"><input name="expectedAdultKg" type="number" inputMode="decimal" min="0.5" max="100" step="any" value={adultKg} onChange={e => { setAdultKg(e.target.value); setAdultTouched(true) }} /></Field>}
      {/* 성별은 표시만 — 권장 열량 계산에는 쓰지 않는다 (2026-10-28 기능 3차) */}
      <Field label="성별 (선택)"><select name="sex" defaultValue={initial?.sex ?? ''}>
        <option value="">고르지 않음</option>
        <option value="male">수컷</option>
        <option value="female">암컷</option>
      </select></Field>
    </fieldset>
    <ErrorText message={error || (invalid ? DOG_FORM_ERROR : '')} />
    {children}
    <Button type="submit" block disabled={busy}>{busy ? '저장 중…' : submitLabel}</Button>
  </form>
}
