// 공용 부품. 모양은 styles/ui.css, 값은 styles/tokens.css. 화면은 이것만 조립한다.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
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

/** <label> 로 감싸므로 라벨 글자가 곧 입력칸의 이름이 된다 */
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="field">
      {label}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
      {error && <span className="field-error" role="alert">{error}</span>}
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

export function Segmented<T extends string>({ value, options, onChange, disabled }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="seg">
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

export function Loading() {
  return <p className="muted" role="status">불러오는 중…</p>
}
