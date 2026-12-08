// 예시 강아지 (2026-11-19 진기 — 캡스톤 경진대회: 처음 오는 분·강아지가 없는 분이 바로 써 볼 수 있게).
// 계정마다 1마리씩, 각자 고유한 문서. 일반 강아지와 데이터 모양이 같고 sample: true 만 붙는다 (규칙의 dogs 칸 목록에 sample 이 있다 · 만든 뒤엔 못 바꾼다 — 2026-11-29 M5).
// 나이는 「3살」— 만드는 날 서울 기준 3년 전 같은 달. 산책 시간은 진기가 정하지 않아 30분(인터뷰 4명이 모두 60분 미만).
import { createDog } from './createDog'

export const SAMPLE_DOG = {
  name: '포미 (예시)',
  breed: '포메라니안',
  sex: 'male' as const,
  neutered: true,
  weightKg: 4.5,
  walkMinPerDay: 30,
  ageYears: 3,
}

/** 서울 기준 지금으로부터 n 년 전 같은 달 "YYYY-MM" */
export function yearsAgoYm(years: number, now = new Date()): string {
  const [y, m] = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).format(now).split('-')
  return `${Number(y) - years}-${m}`
}

/** 이미 예시 강아지가 있으면 그 id 를, 없으면 새로 만들어 내 목록에 붙이고 id 를 돌려준다 */
export async function ensureSampleDog(uid: string, myDogs: { id: string; sample?: boolean }[]): Promise<string> {
  const existing = myDogs.find(d => d.sample === true)
  if (existing) return existing.id
  const { name, breed, sex, neutered, weightKg, walkMinPerDay, ageYears } = SAMPLE_DOG
  // 초대 코드 없음 — 서버가 만든다 (2026-11-29 L3)
  return createDog(uid, { name, breed, sex, neutered, weightKg, walkMinPerDay, birthYm: yearsAgoYm(ageYears), sample: true })
}
