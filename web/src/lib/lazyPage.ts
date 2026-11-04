// 화면 코드를 화면마다 따로 받는다 (들어간 화면만 받아서 첫 로딩이 가볍다). (Prom 에서 가져옴)
// 대신 배포 직후엔 열려 있던 탭이 이제 없는 옛 조각 파일을 찾다 실패한다 → 한 번만 알아서 새로고침한다.
import { lazy, type ComponentType } from 'react'
import { STALE } from './errors'

const RELOADED = 'gyeongang-reloaded-for-new-build'

function markReloaded(): boolean {
  try {
    if (sessionStorage.getItem(RELOADED)) return false
    sessionStorage.setItem(RELOADED, '1')
    return true
  } catch {
    return false // 저장소를 못 쓰면 반복 여부를 모르니 새로고침하지 않는다
  }
}

export function lazyPage<T extends ComponentType<object>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().then(
      m => { try { sessionStorage.removeItem(RELOADED) } catch { /* 무시 */ } return m },
      (e: unknown) => {
        const msg = e instanceof Error ? e.message : String(e)
        if (STALE.test(msg) && markReloaded()) {
          window.location.reload()
          return new Promise<{ default: T }>(() => {}) // 새로고침될 때까지 기다린다
        }
        throw e
      },
    ),
  )
}
