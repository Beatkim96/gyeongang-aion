// 「오늘의 한마디」 (2026-11-19 진기 아이디어 · 디자인 docs/design/inbox/daily-bubble.md — Codex 검토안)
// PC = 옆 메뉴 비숑 위 말풍선(variant="bubble"), 폰 = 홈 인사 아래 카드(variant="card"). 보이는 쪽은 CSS 가 화면 폭으로 고른다.
// 「오늘은 닫기」만 둔다 — 닫은 날짜를 이 기기에 저장, 서울 날짜가 바뀌면 다시 보인다. 눌러서 다음 글 넘기기는 「하루 한 마디」가 흐려져서 안 넣음
// 글 규칙(스펙 6절): 병·증상·효능·위험 식품 이야기 없음. 출처는 docs/daily-tips/
import { useEffect, useState } from 'react'
import tips from '../data/dailyTips.json'
import { MAX_REROLL, pickDaily, tipTone, type DailyTip as Tip } from '../lib/dailyTip'
import { seoulDate } from '../lib/today'
import { useDogs } from '../lib/dogs'
import { findBreed } from '@shared/breeds'
import { useSearchParams } from 'react-router-dom'

const KEY = 'dailyTipClosed'
const readClosed = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }
let memClosed = '' // 저장이 막힌 브라우저용 — 이 화면에서만
const writeClosed = (date: string) => { memClosed = date; try { localStorage.setItem(KEY, date) } catch { /* 저장이 막힌 브라우저 — 이 화면에서만 닫힘 */ } window.dispatchEvent(new Event(CHANGE)) }
// PC 말풍선 · 폰 카드 · 강아지 버튼이 같은 「닫힘」을 본다 — 한쪽에서 바꾸면 이 알림으로 다 같이 다시 읽는다
const CHANGE = 'daily-tip-change'
const isClosedToday = () => (readClosed() || memClosed) === seoulDate()

/** 「오늘은 닫기」 한 걸 되돌린다 — 강아지를 누르면 (11/19 진기) */
export function reopenDailyTip() { writeClosed('') }

/** 오늘 닫혀 있나 — 강아지를 버튼으로 바꿀지 정할 때 */
export function useDailyTipClosed(): boolean {
  const [closed, setClosed] = useState(isClosedToday)
  useEffect(() => {
    const check = () => setClosed(isClosedToday())
    window.addEventListener(CHANGE, check); document.addEventListener('visibilitychange', check)
    const timer = window.setInterval(check, 60_000)
    return () => { window.removeEventListener(CHANGE, check); document.removeEventListener('visibilitychange', check); window.clearInterval(timer) }
  }, [])
  return closed
}
// 새로고침 횟수 — 「날짜|횟수」로 저장해서 날짜가 바뀌면 0 부터
const ROLL_KEY = 'dailyTipRoll'
const readRoll = (date: string) => { try { const [d, n] = (localStorage.getItem(ROLL_KEY) ?? '').split('|'); return d === date ? Math.min(Number(n) || 0, MAX_REROLL) : 0 } catch { return 0 } }
const writeRoll = (date: string, n: number) => { try { localStorage.setItem(ROLL_KEY, `${date}|${n}`) } catch { /* 이 화면에서만 */ } }

export default function DailyTip({ variant }: { variant: 'bubble' | 'card' }) {
  const [date, setDate] = useState(seoulDate)
  const [closed, setClosed] = useState(readClosed)
  const [roll, setRoll] = useState(() => readRoll(seoulDate()))
  // 켜 둔 채 자정을 넘기거나, 다른 앱 갔다 돌아왔을 때 날짜를 다시 본다
  useEffect(() => {
    const check = () => { const d = seoulDate(); setDate(d); setClosed(readClosed() || memClosed); setRoll(readRoll(d)) }
    const timer = window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener(CHANGE, check)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', check); window.removeEventListener(CHANGE, check) }
  }, [])
  // 지금 보고 있는 강아지(?dog=, 없으면 첫째)의 견종 — 그 견종 TMI 가 며칠에 한 번 나온다. 홈과 같은 고르는 법
  const { dogs } = useDogs()
  const [params] = useSearchParams()
  const breedId = findBreed((dogs.find(d => d.id === params.get('dog')) ?? dogs[0])?.breed)?.id // dog.breed 는 한국어 이름이라 id 로 바꾼다
  const tip = pickDaily(tips as Tip[], date, breedId, roll)
  if (!tip || closed === date) return null
  const close = () => writeClosed(date)
  // 새로고침: 하루 MAX_REROLL 번까지. 다 쓰면 버튼이 흐려지고 내일 다시 생긴다
  const left = MAX_REROLL - roll
  const reroll = () => { if (left <= 0) return; const n = roll + 1; writeRoll(date, n); setRoll(n) }
  return (
    <aside className={`daily-tip daily-tip-${variant} daily-tip-${tipTone(date)}`} aria-label="오늘의 한마디">
      <div className="daily-tip-head">
        <b className="daily-tip-title">오늘의 한마디</b>
        <button type="button" className="daily-tip-roll" onClick={reroll} disabled={left <= 0}
          aria-label={left > 0 ? `다른 한마디 보기 (오늘 ${left}번 남음)` : '오늘은 다른 한마디를 다 봤어요'} title={left > 0 ? `다른 한마디 (${left}번 남음)` : '내일 또 볼 수 있어요'}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 4v4.5h-4.5" /></svg>
        </button>
      </div>
      <p className="daily-tip-text" aria-live="polite">{tip.text}</p>
      <button type="button" className="daily-tip-close" onClick={close}>오늘은 닫기</button>
    </aside>
  )
}
