// 홈 화면에 추가 (PWA, 2026-10-28 기능 3차 1).
// 갤럭시(크롬·삼성 인터넷)는 브라우저가 주는 beforeinstallprompt 로 버튼을 띄우고,
// 아이폰 사파리는 그런 이벤트가 없어서 「공유 → 홈 화면에 추가」 안내 글만 보여 준다.
// 이미 설치된 앱(standalone)으로 열었거나 카톡 등 앱 안 브라우저면 아무것도 안 보인다 (인앱 안내가 먼저).
import { useEffect, useState } from 'react'
import { isKakaoInApp, isOtherInApp } from './inApp'

export type InstallMode = 'hidden' | 'button' | 'ios'

export function isIos(ua: string): boolean {
  return /iPhone|iPad|iPod/i.test(ua)
}

/** 순수 함수 — 어떤 설치 안내를 보일지 */
export function installMode({ ua, standalone, canPrompt }: { ua: string; standalone: boolean; canPrompt: boolean }): InstallMode {
  if (standalone) return 'hidden'
  if (isKakaoInApp(ua) || isOtherInApp(ua)) return 'hidden'
  if (isIos(ua)) return 'ios'
  return canPrompt ? 'button' : 'hidden'
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)
}

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice?: Promise<{ outcome: string }> }
let deferred: PromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(fn => fn())

/** 앱이 뜰 때 한 번 — beforeinstallprompt 는 페이지가 열릴 때 한 번만 오므로 화면보다 먼저 받아 둔다 */
export function captureInstallPrompt() {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault() // 브라우저 기본 띠 대신 우리 버튼으로
    deferred = event as PromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => { deferred = null; notify() })
}

export function useInstall() {
  const [, setTick] = useState(0)
  useEffect(() => {
    const fn = () => setTick(t => t + 1)
    listeners.add(fn)
    return () => { listeners.delete(fn) }
  }, [])
  const mode = installMode({ ua: navigator.userAgent, standalone: isStandalone(), canPrompt: deferred != null })
  async function install() {
    const event = deferred
    if (!event) return
    deferred = null // 한 번 쓴 이벤트는 다시 못 쓴다
    notify()
    await event.prompt().catch(() => undefined)
  }
  return { mode, install }
}
