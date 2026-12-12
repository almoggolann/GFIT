import { useEffect, useState, type ReactNode } from 'react'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`bg-card rounded-2xl p-4 ${className}`}>{children}</div>
}

export function Btn({
  children, onClick, kind = 'primary', className = '', disabled, type = 'button',
}: {
  children: ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'soft'
  className?: string; disabled?: boolean; type?: 'button' | 'submit'
}) {
  const k = {
    primary: 'bg-accent text-accent-ink font-bold',
    soft: 'bg-card2 text-white',
    ghost: 'bg-transparent text-muted border border-line',
    danger: 'bg-transparent text-danger border border-danger/50',
  }[kind]
  return (
    <button type={type} disabled={disabled} onClick={onClick}
      className={`rounded-xl px-4 py-3 active:scale-[0.98] transition disabled:opacity-40 ${k} ${className}`}>
      {children}
    </button>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/60" onClick={onClose}>
      <div className="w-full max-h-[88vh] overflow-y-auto rounded-t-3xl bg-card p-5 safe-bottom" onClick={e => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
        {title && <h2 className="mb-3 text-lg font-bold">{title}</h2>}
        {children}
      </div>
    </div>
  )
}

export function Stepper({
  value, onChange, step, min = 0, suffix, big,
}: { value: number; onChange: (v: number) => void; step: number; min?: number; suffix?: string; big?: boolean }) {
  const [txt, setTxt] = useState(String(value))
  useEffect(() => setTxt(String(value)), [value])
  return (
    <div className="flex items-center gap-1" dir="ltr">
      <button className="h-10 w-8 rounded-lg bg-card2 text-lg active:bg-line" onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))}>−</button>
      <div className="flex flex-col items-center">
        <input inputMode="decimal" value={txt}
          onChange={e => setTxt(e.target.value)}
          onBlur={() => { const n = parseFloat(txt.replace(',', '.')); if (!isNaN(n)) onChange(Math.max(min, n)); else setTxt(String(value)) }}
          onFocus={e => e.target.select()}
          className={`num w-12 bg-transparent text-center font-bold outline-none ${big ? 'text-2xl' : 'text-lg'}`} />
        {suffix && <span className="-mt-1 text-[10px] text-muted">{suffix}</span>}
      </div>
      <button className="h-10 w-8 rounded-lg bg-card2 text-lg active:bg-line" onClick={() => onChange(+(value + step).toFixed(2))}>+</button>
    </div>
  )
}

export function Scale({ value, onChange, labels }: { value: number; onChange: (n: number) => void; labels?: [string, string] }) {
  return (
    <div>
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} onClick={() => onChange(n)}
            className={`num h-11 flex-1 rounded-xl text-lg font-bold ${value === n ? 'bg-accent text-accent-ink' : 'bg-card2'}`}>{n}</button>
        ))}
      </div>
      {labels && <div className="mt-1 flex justify-between text-xs text-muted"><span>{labels[0]}</span><span>{labels[1]}</span></div>}
    </div>
  )
}

export function Toast({ msg }: { msg: string | null }) {
  if (!msg) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center safe-top">
      <div className="mt-3 rounded-2xl bg-accent px-5 py-3 font-bold text-accent-ink shadow-xl">{msg}</div>
    </div>
  )
}

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}
