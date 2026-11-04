// 밝게 ↔ 어둡게 버튼. 그림은 「누르면 될 모양」 — 밝을 땐 달, 어두울 땐 해.
import { useTheme } from '../lib/theme'

export default function ThemeToggle() {
  const [theme, setTheme] = useTheme()
  const dark = theme === 'dark'
  return (
    <button type="button" className="theme-btn" aria-label={dark ? '밝게 보기' : '어둡게 보기'} title={dark ? '밝게 보기' : '어둡게 보기'} onClick={() => setTheme(dark ? 'light' : 'dark')}>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        {dark
          ? <path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm-1-5h2v3h-2zm0 17h2v3h-2zM2 11h3v2H2zm17 0h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zm12.1 12.1 1.4-1.4 2.1 2.1-1.4 1.4zM4.2 18.4l2.1-2.1 1.4 1.4-2.1 2.1zM16.3 6.3l2.1-2.1 1.4 1.4-2.1 2.1z" />
          : <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />}
      </svg>
    </button>
  )
}
