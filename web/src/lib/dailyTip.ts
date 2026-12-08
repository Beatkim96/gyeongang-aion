// 「오늘의 한마디」 — 서울 날짜마다 하나 (2026-11-19 진기). 글은 data/dailyTips.json (출처는 docs/daily-tips/)
// 랜덤이지만 하루 동안은 고정: 날짜 → 날 번호 → 섞어 둔 순서에서 하나. 새로고침·PC/폰 어디서 봐도 같은 글이다.
// 그냥 Math.random 은 새로고침마다 바뀌어 「오늘의」가 아니게 돼서 안 썼다.
import { seoulDate } from './today'

export type DailyTip = { id: string; kind: 'tip' | 'tmi'; text: string; season?: 'summer' | 'winter' | 'rainy' | null; breedId?: string | null }

const DAY_MS = 86_400_000

/** 서울 날짜(YYYY-MM-DD) → 1970-01-01 부터 며칠째 */
export function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
}

// 계절 한정 글은 그 달에만 (서울 기준 월)
function inSeason(season: DailyTip['season'], month: number): boolean {
  if (!season) return true
  if (season === 'summer') return month >= 6 && month <= 8
  if (season === 'rainy') return month === 6 || month === 7
  return month >= 11 || month <= 2 // winter — 한국은 11월부터 춥다
}

// 시드 고정 섞기 (mulberry32) — 목록 순서(팁 묶음·견종 묶음)가 그대로 나오지 않게. 목록이 바뀌면 순서도 바뀐다
function shuffled<T>(items: T[], seed: number): T[] {
  let s = seed >>> 0
  const rand = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
  return out
}

// 우리 강아지 견종 TMI 는 이 날 수마다 하루 (11/19 진기 「등록한 견종 비율을 높이자」). 그냥 섞으면 115개 중 2개라 두 달에 한 번꼴이었다.
// 견종마다 글이 2개뿐이라 더 자주 하면 같은 글이 너무 빨리 돌아온다 (4일마다 → 같은 글은 8일마다)
export const MY_BREED_EVERY = 4

/** 그 날의 한마디. 목록을 한 바퀴 다 돌기 전엔 같은 글이 안 나온다 (바퀴마다 다시 섞음). breedId 를 주면 그 견종 TMI 가 MY_BREED_EVERY 일마다 */
// 「다른 한마디」 새로고침 — 하루 이만큼 (11/19 진기)
export const MAX_REROLL = 5

/** roll = 오늘 새로고침 누른 횟수. 0 이면 그 날의 글, 1~ 이면 그 글을 뺀 나머지에서 날마다 섞은 순서대로 — 새로고침끼리는 안 겹친다 */
export function pickDaily(items: DailyTip[], date: string = seoulDate(), breedId?: string | null, roll = 0): DailyTip | null {
  const base = pickBase(items, date, breedId)
  if (roll <= 0 || !base) return base
  const month = Number(date.slice(5, 7))
  const others = items.filter(t => inSeason(t.season, month) && t.id !== base.id)
  if (others.length === 0) return base
  return shuffled(others, dayNumber(date) * 31 + 7)[(roll - 1) % others.length]
}

function pickBase(items: DailyTip[], date: string, breedId?: string | null): DailyTip | null {
  const month = Number(date.slice(5, 7))
  const day = dayNumber(date)
  const mine = breedId ? items.filter(t => t.kind === 'tmi' && t.breedId === breedId) : []
  if (mine.length > 0 && day % MY_BREED_EVERY === 0) return mine[Math.floor(day / MY_BREED_EVERY) % mine.length]
  // 나머지 날은 내 견종 글을 뺀 목록에서 — 그래야 어제(내 견종 날)와 겹칠 일이 없다
  const pool = items.filter(t => inSeason(t.season, month) && !mine.includes(t))
  if (pool.length === 0) return null
  return roundOrder(pool, Math.floor(day / pool.length))[day % pool.length]
}

/** 그 날의 말풍선 색 — 파랑 / 노랑 (11/19 진기). 글과 따로 날짜로 정해서 같은 글이 다른 날엔 다른 색일 수 있다. 하루 동안은 고정 */
export function tipTone(date: string = seoulDate()): 'sky' | 'butter' {
  return shuffled([0, 1], dayNumber(date) * 7919)[0] === 0 ? 'sky' : 'butter'
}

// 바퀴 경계에서 어제(앞 바퀴 마지막)와 오늘(새 바퀴 첫째)이 같은 글이면 첫째·둘째를 바꾼다
function roundOrder(pool: DailyTip[], round: number): DailyTip[] {
  const order = shuffled(pool, round)
  const prevLast = shuffled(pool, round - 1)[pool.length - 1]
  if (order.length > 1 && order[0].id === prevLast.id) [order[0], order[1]] = [order[1], order[0]]
  return order
}
