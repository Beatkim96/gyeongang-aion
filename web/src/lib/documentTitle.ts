import { useEffect } from 'react'

/** 탭 제목 = 「화면 제목 · 견강하게」 (11/29 접근성 A7 — 예전엔 모든 화면이 「견강하게」). 화면을 떠나면 원래 제목으로 */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    const before = document.title
    document.title = title ? `${title} · 견강하게` : '견강하게'
    return () => { document.title = before }
  }, [title])
}
