// 예방접종 화면 도우미 (2026-11-25) — 순수 함수라 시험하기 쉽다. 일정·계산 자체는 @shared/vaccines (서버 알림과 같은 식)
import { birthDay, daysBetween, isVaccineId, isYmd, VACCINE_MEMO_MAX, type DueBasis, type NextDue, type VaccineId, type VaccineInfo } from '@shared/vaccines'

/** 예정일이 어디서 나왔는지 — 화면에 짧게 */
export const BASIS_LABEL: Record<DueBasis, string> = {
  override: '병원에서 정한 날',
  series: '기초 접종 간격으로 계산',
  booster: '생후 26주 접종',
  adult: '추가 접종 주기로 계산',
  // 11/29 점검 H3: 「권장」은 우리 말이 아니라서 — 출처에 적힌 주령을 옮긴 것임을 이름표에 그대로
  first: '출처에 적힌 첫 접종 주령',
  askVet: '',
  none: '',
}

/** 「다음 접종」 목록 한 줄 + 오른쪽 「N일 남음」을 보일지.
 *  선택 백신(askVet)은 날짜 없이 「맞힐지는 병원과 정해요」 — 근거 약한 주령 · 간격으로 날짜를 만들지 않는다 (11/29 H3) */
export function planLine(info: Pick<VaccineInfo, 'firstWeeks'>, next: NextDue): { text: string; countdown: boolean } {
  const lastPart = next.last ? `마지막 ${next.last}` : '기록 없음'
  if (next.basis === 'askVet') return { text: next.last ? `${lastPart} · 다음 날짜는 병원과 정해요` : `${lastPart} — 맞힐지는 병원과 정해요`, countdown: false }
  if (!next.due || next.basis === 'none') return { text: lastPart, countdown: false }
  if (next.basis === 'first') return { text: `${lastPart} · ${BASIS_LABEL.first}: 생후 ${info.firstWeeks}주 (${next.due} 무렵)`, countdown: false }
  return { text: `${lastPart} · ${BASIS_LABEL[next.basis]} ${next.due}`, countdown: true }
}

/** 규칙 validYmd 와 같은 범위 (20xx 년) */
export const VACCINE_MIN_DATE = '2000-01-01'
export const VACCINE_MAX_DATE = '2099-12-31'
export type DoseForm = { vaccineId: string; at: string; nextDue: string; memo: string }

/** 입력이 저장 가능한지 — 안 되면 이유 한 줄, 되면 '' (규칙과 같은 선 + 맞은 날은 오늘까지) */
export function doseFormError(form: DoseForm, today: string): string {
  if (!isVaccineId(form.vaccineId)) return '백신을 골라 주세요'
  if (!isYmd(form.at)) return '맞은 날을 골라 주세요'
  if (form.at > today) return '맞은 날은 오늘까지 고를 수 있어요'
  // 규칙(firestore.rules validYmd)이 2000~2099년만 받는다 — 화면에서도 같은 선 (2026-11-29 점검 B3-3: 1999년은 말없이 거절됐다)
  if (form.at < VACCINE_MIN_DATE) return '맞은 날은 2000년 1월 1일부터 고를 수 있어요'
  if (form.nextDue && (!isYmd(form.nextDue) || form.nextDue > VACCINE_MAX_DATE)) return '다음 접종일 형식이 맞지 않아요'
  if (form.nextDue && form.nextDue <= form.at) return '다음 접종일은 맞은 날 뒤로 골라 주세요'
  if (form.memo.trim().length > VACCINE_MEMO_MAX) return `메모는 ${VACCINE_MEMO_MAX}자까지예요`
  return ''
}

/** 저장할 칸 — 빈 칸은 아예 안 넣는다 (규칙: 있으면 형식 검사). 고칠 땐 화면이 빠진 칸을 deleteField 로 지운다 */
export function doseFields(form: DoseForm): { vaccineId: VaccineId; at: string; nextDue?: string; memo?: string } {
  const out: { vaccineId: VaccineId; at: string; nextDue?: string; memo?: string } = { vaccineId: form.vaccineId as VaccineId, at: form.at }
  if (form.nextDue) out.nextDue = form.nextDue
  const memo = form.memo.trim()
  if (memo) out.memo = memo
  return out
}

/** 「생후 10주」 / 「3살」 — 일정 표를 읽을 때 기준. 생년월은 15일로 본다 (shared birthDay, 11/29 점검 B13) */
export function ageLabel(birthYm: string | null | undefined, today: string): string {
  const birth = birthDay(birthYm)
  if (!birth) return ''
  const days = daysBetween(birth, today)
  if (days < 0) return ''
  if (days < 26 * 7) return `생후 ${Math.floor(days / 7)}주 무렵`
  const months = Math.floor(days / 30.44)
  return months < 12 ? `생후 ${months}개월 무렵` : `${Math.floor(months / 12)}살`
}

/** 「3일 남음」 · 「오늘」 · 「2일 지남」 */
export function daysLeftLabel(daysLeft: number): string {
  return daysLeft > 0 ? `${daysLeft}일 남음` : daysLeft === 0 ? '오늘' : `${-daysLeft}일 지남`
}
