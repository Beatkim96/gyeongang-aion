// 공용 부품. 모양은 styles/ui.css, 값은 styles/tokens.css. 화면은 이것만 조립한다.
import { useId, useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Variant = 'primary' | 'secondary' | 'danger'

export function Button({ variant = 'primary', block, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean }) {
  return <button {...rest} className={`btn btn-${variant} ${block ? 'btn-block' : ''} ${className}`} />
}

export function LinkButton({ to, variant = 'primary', block, children }: { to: string; variant?: Variant; block?: boolean; children: ReactNode }) {
  return <Link to={to} className={`btn btn-${variant} ${block ? 'btn-block' : ''}`}>{children}</Link>
}

export function Card({ tone = 'plain', className = '', children }: { tone?: 'plain' | 'sky' | 'butter' | 'blush'; className?: string; children: ReactNode }) {
  return <section className={`card ${tone === 'plain' ? '' : `card-${tone}`} ${className}`}>{children}</section>
}

/** <label> 로 감싸므로 라벨을 누르면 칸으로 간다.
 *  11/29 접근성 A12: 예전엔 힌트·오류 글자까지 칸 이름으로 통째로 읽혔다 → 칸 이름은 라벨 글자만(aria-labelledby),
 *  힌트·오류는 설명(aria-describedby), 오류가 있으면 aria-invalid. 칸이 검색칸처럼 한 겹 안에 있어도 되게 그려진 뒤 안쪽 첫 입력칸에 붙인다 */
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  const id = useId()
  const ref = useRef<HTMLLabelElement>(null)
  const labelId = `${id}-label`, hintId = `${id}-hint`, errorId = `${id}-error`
  useLayoutEffect(() => {
    const control = ref.current?.querySelector('input, select, textarea')
    if (!control) return
    control.setAttribute('aria-labelledby', labelId)
    const described = [hint ? hintId : '', error ? errorId : ''].filter(Boolean).join(' ')
    if (described) control.setAttribute('aria-describedby', described); else control.removeAttribute('aria-describedby')
    if (error) control.setAttribute('aria-invalid', 'true'); else control.removeAttribute('aria-invalid')
  })
  return (
    <label className="field" ref={ref}>
      <span id={labelId}>{label}</span>
      {children}
      {hint && <span className="field-hint" id={hintId}>{hint}</span>}
      {error && <span className="field-error" id={errorId} role="alert">{error}</span>}
    </label>
  )
}

export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'accent' | 'toxic' | 'caution'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

/** 먹은 양 / 권장량. 넘어도 링은 한 바퀴에서 멈춘다 — 넘은 양은 화면이 숫자로 따로 적는다 */
export function ProgressRing({ value, max, size = 180 }: { value: number; max: number; size?: number }) {
  const stroke = 16
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0
  return (
    <div className="ring" style={{ width: size, height: size }} role="progressbar" aria-label="오늘 먹은 열량" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-valuetext={`${Math.round(value)} / ${max} kcal`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
        <circle className="ring-bar" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={c * (1 - ratio)} />
      </svg>
      <div className="ring-label"><b className="num">{Math.round(value)}</b><span className="muted">kcal</span></div>
    </div>
  )
}

/** 11/29 접근성 A12: 단추 묶음 — role="group" + 묶음 이름(label, 「사료·간식 고르기」처럼). 눌린 단추는 aria-pressed */
export function Segmented<T extends string>({ value, options, onChange, disabled, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(o => <button type="button" key={o.value} aria-pressed={value === o.value} disabled={disabled} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><b>{title}</b>{children}</div>
}

export function ErrorText({ message }: { message: string }) {
  return message ? <p className="error-text" role="alert">{message}</p> : null
}

/** slow: 오래 걸릴 때 연결 안내를 같이 (2026-11-29 점검 B1 — lib/dogs.ts stalled) */
export function Loading({ slow = false }: { slow?: boolean }) {
  return <p className="muted" role="status">불러오는 중…{slow && <><br /><span className="small">연결이 느려요. 인터넷 연결을 확인해 주세요. 연결되면 이어서 불러와요.</span></>}</p>
}

/** 연결이 끊겨 캐시로 보여 주는 중이라는 띠 (2026-11-29 진기 B1 — 등록 화면으로 튕기지 않고 오늘 화면 그대로) */
export const OFFLINE_TEXT = '인터넷 연결이 끊겼어요. 저장해 둔 내용으로 보여 드려요. 연결되면 자동으로 최신으로 바뀌어요.'
export function OfflineBanner() {
  return <p className="offline-banner small" role="status">{OFFLINE_TEXT}</p>
}
