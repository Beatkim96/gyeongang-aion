// 안고 재기 체중 (2026-11-16 인터뷰 근거 기능 4) — 체중을 모르는 2/4 가 등록 첫 칸에서 막힌다.
// 안고 잰 무게 − 내 무게 = 강아지 체중. 저장하는 새 값은 없고, 결과를 체중 칸에 넣어 줄 뿐이다.

export type HoldWeighResult = { ok: true; kg: number } | { ok: false; reason: 'empty' | 'notBigger' | 'tooBig' }

/** 0.01 kg 단위로 반올림. 체중 칸의 허용 범위(0 초과 120 미만)를 넘으면 ok:false */
export function holdWeigh(withDog: string, alone: string): HoldWeighResult {
  const a = Number(withDog), b = Number(alone)
  if (withDog.trim() === '' || alone.trim() === '' || !Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return { ok: false, reason: 'empty' }
  const kg = Math.round((a - b) * 100) / 100
  if (kg <= 0) return { ok: false, reason: 'notBigger' }
  if (kg >= 120) return { ok: false, reason: 'tooBig' }
  return { ok: true, kg }
}
