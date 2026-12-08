// 성분표 읽기 실패 문구 (2026-11-26 점검 B4) — 원인별로 다른 말을 한다.
// 전엔 하루 상한·사진 형식만 따로 두고 나머지(서버 과부하·설정 문제·시간 초과·인터넷 끊김)를 전부
// 「흔들리지 않게 다시 찍어 주세요」로 바꿔서, 사진 문제가 아닌데도 다시 찍게 만들었다.
// 서버(functions/src/label.ts labelFailure)가 details.reason 을 같이 보낸다: busy · photo · server · limit
export type LabelFailure = { code?: string; message?: string; details?: unknown }

const PHOTO_TIP = '성분표를 읽지 못했어요. 흔들리지 않게, 반사광이 숫자를 가리지 않게 다시 찍어 주세요.'
const HANGUL = /[가-힣]/

export function labelErrorMessage(e: unknown, online = true): string {
  const f = (e ?? {}) as LabelFailure
  const code = (f.code ?? '').replace(/^functions\//, '')
  const reason = typeof f.details === 'object' && f.details !== null ? (f.details as { reason?: unknown }).reason : undefined
  const serverText = typeof f.message === 'string' && HANGUL.test(f.message) ? f.message : ''
  if (code === 'unauthenticated') return '로그인이 풀렸어요. 새로고침하고 다시 로그인해 주세요.'
  // 인터넷이 끊기면 Firebase 는 「internal」로 준다 — 사진 탓으로 보이지 않게 먼저 거른다
  if (!online) return '인터넷이 끊겼어요. 연결된 뒤 같은 사진으로 다시 해 주세요.'
  if (code === 'resource-exhausted') return serverText || '오늘 읽을 수 있는 장 수를 다 썼어요. 내일 다시 찍어 주세요.'
  if (code === 'deadline-exceeded') return '읽는 데 너무 오래 걸렸어요. 잠시 뒤 같은 사진으로 다시 해 주세요.'
  if (code === 'unavailable') return serverText || '연결이 불안정해요. 잠시 뒤 다시 해 주세요.'
  if (code === 'invalid-argument') return serverText || PHOTO_TIP
  if (reason === 'photo') return serverText || PHOTO_TIP
  // 서버가 한국어로 원인을 보냈으면 그대로 (「서버 설정 문제예요」 등)
  if (serverText) return serverText
  // 서버가 원인을 못 붙인 실패(함수가 죽음·응답이 깨짐) — 사진 문제라고 단정하지 않는다
  return '서버에서 문제가 생겼어요. 잠시 뒤 다시 해 주세요. 계속 안 되면 「불편한 점 알려주기」로 알려 주세요.'
}
