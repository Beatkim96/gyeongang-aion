// 밝게 / 어둡게. 기본은 밝게 (2026-11-16 저녁 진기 「밝게 고정이 확실히 좋아. 앱도 밝게 시작」 — 같은 날 낮의 「기본 어둡게」를 되돌림).
// 폰 설정은 따라가지 않는다. 어둡게를 고른 사람만 그 값이 남는다.
// 고른 값은 이 브라우저에만 남는다. 첫 화면이 그려지기 전의 적용은 index.html 의 짧은 스크립트가 한다.
import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'
const KEY = 'gyeongang-theme'
const EVENT = 'gyeongang-theme-change'

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

export function setTheme(theme: Theme) {
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark'
  else delete document.documentElement.dataset.theme
  // 브라우저에게도 알려준다 — 스크롤바·입력칸 기본 모양, 그리고 「이 화면은 직접 어둡게 했으니 덧칠하지 마」
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme === 'dark' ? 'dark' : 'only light')
  // 기본이 밝게라서 「어둡게」를 골랐을 때만 적어 둔다
  try { if (theme === 'dark') localStorage.setItem(KEY, 'dark'); else localStorage.removeItem(KEY) } catch { /* 저장을 못 해도 이번 화면에서는 바뀐다 */ }
  window.dispatchEvent(new Event(EVENT))
}

/** 버튼이 여러 곳(위 띠 · 옆 메뉴 · 소개 화면)에 있어서, 한 곳에서 바꾸면 나머지도 같이 바뀌게 한다 */
export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, set] = useState<Theme>(currentTheme)
  useEffect(() => {
    const sync = () => set(currentTheme())
    window.addEventListener(EVENT, sync)
    return () => window.removeEventListener(EVENT, sync)
  }, [])
  return [theme, setTheme]
}
