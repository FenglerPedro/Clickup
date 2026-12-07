import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { X, Check, Loader2 } from 'lucide-react'
import { cn, initials, prio } from '../lib/utils'
import type { Profile, Status, Tag as TagT } from '../lib/types'

/* ---------- hooks ---------- */
export function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now())
  useEffect(() => { const i = setInterval(() => setN(Date.now()), ms); return () => clearInterval(i) }, [ms])
  return n
}
export function useLocal<T>(key: string, init: T) {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : init } catch { return init } })
  const set = (x: T) => { setV(x); try { localStorage.setItem(key, JSON.stringify(x)) } catch {} }
  return [v, set] as const
}
export function useMedia(q: string) {
  const [m, setM] = useState(() => matchMedia(q).matches)
  useEffect(() => { const mq = matchMedia(q); const f = () => setM(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f) }, [q])
  return m
}

/* ---------- toast + dialogs (globais) ---------- */
type ToastMsg = { id: number; msg: string; kind: 'info' | 'error' | 'ok' }
const bus = new EventTarget()
let tid = 0
export const toast = (msg: string, kind: ToastMsg['kind'] = 'info') =>
  bus.dispatchEvent(new CustomEvent('toast', { detail: { id: ++tid, msg, kind } }))

type AskText = { title: string; value?: string; placeholder?: string; okLabel?: string; resolve: (v: string | null) => void }
type AskConfirm = { message: string; danger?: boolean; okLabel?: string; resolve: (v: boolean) => void }
export const askText = (o: Omit<AskText, 'resolve'>) => new Promise<string | null>((resolve) => bus.dispatchEvent(new CustomEvent('ask', { detail: { ...o, resolve } })))
export const askConfirm = (message: string, danger = true, okLabel = 'Confirmar') => new Promise<boolean>((resolve) => bus.dispatchEvent(new CustomEvent('confirm', { detail: { message, danger, okLabel, resolve } })))

export function GlobalHost() {
  const [toasts, setToasts] = useState<ToastMsg[]>([])
  const [ask, setAsk] = useState<AskText | null>(null)
  const [conf, setConf] = useState<AskConfirm | null>(null)
  const [val, setVal] = useState('')
  useEffect(() => {
    const t = (e: Event) => {
      const d = (e as CustomEvent).detail as ToastMsg
      setToasts((x) => [...x, d]); setTimeout(() => setToasts((x) => x.filter((y) => y.id !== d.id)), 4000)
    }
    const a = (e: Event) => { const d = (e as CustomEvent).detail as AskText; setVal(d.value ?? ''); setAsk(d) }
    const c = (e: Event) => setConf((e as CustomEvent).detail)
    bus.addEventListener('toast', t); bus.addEventListener('ask', a); bus.addEventListener('confirm', c)
    return () => { bus.removeEventListener('toast', t); bus.removeEventListener('ask', a); bus.removeEventListener('confirm', c) }
  }, [])
  return (
    <>
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 items-center pointer-events-none px-3 w-full">
        {toasts.map((t) => (
          <div key={t.id} className={cn('anim-pop pointer-events-auto max-w-md rounded-lg px-4 py-2.5 text-sm shadow-lg border', t.kind === 'error' ? 'bg-red-600 text-white border-red-700' : t.kind === 'ok' ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-surface text-fg border-line')}>
            {t.msg}
          </div>
        ))}
      </div>
      {ask && (
        <Modal onClose={() => { ask.resolve(null); setAsk(null) }} title={ask.title} size="sm" z={80}>
          <form className="p-4 pt-0 space-y-3" onSubmit={(e) => { e.preventDefault(); ask.resolve(val.trim() || null); setAsk(null) }}>
            <input autoFocus value={val} onChange={(e) => setVal(e.target.value)} placeholder={ask.placeholder}
              className="w-full rounded-lg border border-line bg-surface2 px-3 py-2 outline-none focus:border-brand" />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => { ask.resolve(null); setAsk(null) }}>Cancelar</Button>
              <Button type="submit">{ask.okLabel ?? 'Salvar'}</Button>
            </div>
          </form>
        </Modal>
      )}
      {conf && (
        <Modal onClose={() => { conf.resolve(false); setConf(null) }} title="Confirmar" size="sm" z={80}>
          <div className="p-4 pt-0 space-y-4">
            <p className="text-sm text-muted">{conf.message}</p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => { conf.resolve(false); setConf(null) }}>Cancelar</Button>
              <Button variant={conf.danger ? 'danger' : 'primary'} onClick={() => { conf.resolve(true); setConf(null) }}>{conf.okLabel}</Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

/* ---------- botões ---------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'soft' | 'danger' | 'outline'; size?: 'sm' | 'md'; loading?: boolean }
export function Button({ variant = 'primary', size = 'md', loading, className, children, ...p }: BtnProps) {
  const v = {
    primary: 'bg-brand text-brand-fg hover:opacity-90',
    ghost: 'hover:bg-hover text-fg',
    soft: 'bg-brand-soft text-brand hover:opacity-80',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    outline: 'border border-line hover:bg-hover',
  }[variant]
  return (
    <button {...p} disabled={p.disabled || loading}
      className={cn('inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition disabled:opacity-50 whitespace-nowrap', size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm', v, className)}>
      {loading && <Loader2 size={14} className="animate-spin" />}
      {children}
    </button>
  )
}
export function IconBtn({ className, children, title, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...p} title={title} aria-label={title} className={cn('inline-flex items-center justify-center rounded-md p-1.5 text-muted hover:bg-hover hover:text-fg transition disabled:opacity-40', className)}>{children}</button>
}

/* ---------- modal ---------- */
export function Modal({ children, onClose, title, size = 'md', z = 50, bare = false }: { children: ReactNode; onClose: () => void; title?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; z?: number; bare?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', k)
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onClose])
  const w = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl' }[size]
  return createPortal(
    <div className="fixed inset-0 flex items-end sm:items-center justify-center bg-black/50" style={{ zIndex: z }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={cn('anim-sheet sm:anim-pop bg-surface text-fg w-full border border-line shadow-2xl flex flex-col max-h-[100dvh] sm:max-h-[92vh] rounded-t-2xl sm:rounded-2xl overflow-hidden', w, size !== 'sm' && 'h-[96dvh] sm:h-auto')}>
        {!bare && title !== undefined && (
          <div className="flex items-center justify-between px-4 py-3">
            <h2 className="font-semibold">{title}</h2>
            <IconBtn onClick={onClose} title="Fechar"><X size={18} /></IconBtn>
          </div>
        )}
        {children}
      </div>
    </div>, document.body)
}

/* ---------- popover ---------- */
export function Popover({ button, children, width = 240, align = 'left' }: {
  button: (o: { open: boolean; toggle: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
  width?: number; align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  const trig = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; maxH: number } | null>(null)

  useLayoutEffect(() => {
    if (!open || !trig.current) return
    const r = trig.current.getBoundingClientRect()
    const vw = window.innerWidth, vh = window.innerHeight
    const w = Math.min(width, vw - 16)
    let left = align === 'right' ? r.right - w : r.left
    left = Math.max(8, Math.min(left, vw - w - 8))
    const below = vh - r.bottom - 8, above = r.top - 8
    if (below >= 220 || below >= above) setPos({ left, top: r.bottom + 4, maxH: Math.min(420, below - 4) })
    else setPos({ left, bottom: vh - r.top + 4, maxH: Math.min(420, above - 4) })
  }, [open, width, align])

  useEffect(() => {
    if (!open) return
    const d = (e: Event) => { const t = e.target as Node; if (panel.current?.contains(t) || trig.current?.contains(t)) return; setOpen(false) }
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('pointerdown', d); window.addEventListener('keydown', k, true)
    return () => { document.removeEventListener('pointerdown', d); window.removeEventListener('keydown', k, true) }
  }, [open])

  return (
    <>
      <span ref={trig} className="inline-flex">{button({ open, toggle: () => setOpen((o) => !o) })}</span>
      {open && createPortal(
        <div ref={panel} className="anim-pop fixed z-[90] rounded-xl border border-line bg-surface text-fg shadow-xl overflow-y-auto"
          style={{ width: Math.min(width, window.innerWidth - 16), left: pos?.left ?? -999, top: pos?.top, bottom: pos?.bottom, maxHeight: pos?.maxH, visibility: pos ? 'visible' : 'hidden' }}>
          {children(() => setOpen(false))}
        </div>, document.body)}
    </>
  )
}

export function MenuItem({ icon, children, onClick, danger, active, right }: { icon?: ReactNode; children: ReactNode; onClick?: () => void; danger?: boolean; active?: boolean; right?: ReactNode }) {
  return (
    <button onClick={onClick} className={cn('w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-hover', danger && 'text-red-500', active && 'bg-hover')}>
      {icon && <span className="shrink-0 text-muted">{icon}</span>}
      <span className="flex-1 truncate">{children}</span>
      {right}
      {active && <Check size={14} className="text-brand shrink-0" />}
    </button>
  )
}
export const MenuSep = () => <div className="my-1 border-t border-line" />

export function Menu({ trigger, items, align = 'right', width = 200 }: { trigger: ReactNode; items: ({ label: string; icon?: ReactNode; onClick: () => void; danger?: boolean } | 'sep' | null)[]; align?: 'left' | 'right'; width?: number }) {
  return (
    <Popover align={align} width={width} button={({ toggle }) => <span onClick={(e) => { e.stopPropagation(); toggle() }} className="inline-flex cursor-pointer">{trigger}</span>}>
      {(close) => <div className="py-1">{items.map((it, i) => it === 'sep' ? <MenuSep key={i} /> : it && <MenuItem key={i} icon={it.icon} danger={it.danger} onClick={() => { close(); it.onClick() }}>{it.label}</MenuItem>)}</div>}
    </Popover>
  )
}

/* ---------- peças visuais ---------- */
export function Avatar({ p, size = 24, ring }: { p?: Pick<Profile, 'name' | 'color'> | null; size?: number; ring?: boolean }) {
  return (
    <span title={p?.name} className={cn('inline-flex items-center justify-center rounded-full text-white font-semibold shrink-0 select-none', ring && 'ring-2 ring-surface')}
      style={{ width: size, height: size, background: p?.color ?? '#9ca3af', fontSize: Math.max(9, size * 0.4) }}>
      {p ? initials(p.name) : '?'}
    </span>
  )
}
export function AvatarStack({ people, max = 3, size = 22 }: { people: Profile[]; max?: number; size?: number }) {
  if (!people.length) return null
  return (
    <span className="inline-flex -space-x-1.5">
      {people.slice(0, max).map((p) => <Avatar key={p.id} p={p} size={size} ring />)}
      {people.length > max && <span className="inline-flex items-center justify-center rounded-full bg-surface2 text-[10px] text-muted ring-2 ring-surface" style={{ width: size, height: size }}>+{people.length - max}</span>}
    </span>
  )
}
export function StatusPill({ s, onClick, className }: { s?: Pick<Status, 'name' | 'color'> | null; onClick?: () => void; className?: string }) {
  const c = s?.color ?? '#9ca3af'
  return (
    <span onClick={onClick} className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap max-w-full', onClick && 'cursor-pointer hover:opacity-80', className)} style={{ background: c + '26' }}>
      <span className="size-2 rounded-full shrink-0" style={{ background: c }} />
      <span className="truncate">{s?.name ?? 'Sem status'}</span>
    </span>
  )
}
export function PriorityFlag({ v, label = false, size = 14 }: { v: number; label?: boolean; size?: number }) {
  const p = prio(v)
  return (
    <span className="inline-flex items-center gap-1 text-xs" style={{ color: v ? p.color : undefined }}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill={v ? p.color : 'none'} stroke={v ? p.color : 'currentColor'} strokeWidth="2" className={cn(!v && 'text-muted')}><path d="M5 21V4m0 0h11l-2 4 2 4H5" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {label && <span className={cn(!v && 'text-muted')}>{p.label}</span>}
    </span>
  )
}
export function TagChip({ t, onRemove }: { t: Pick<TagT, 'name' | 'color'>; onRemove?: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap" style={{ background: t.color + '2e', color: t.color }}>
      {t.name}{onRemove && <button onClick={onRemove}><X size={10} /></button>}
    </span>
  )
}
export function ColorPicker({ value, onChange, colors }: { value: string; onChange: (c: string) => void; colors: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {colors.map((c) => (
        <button key={c} type="button" onClick={() => onChange(c)} className={cn('size-6 rounded-full border-2 transition', value === c ? 'border-fg scale-110' : 'border-transparent')} style={{ background: c }} />
      ))}
    </div>
  )
}
export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-4 text-muted">
      {icon && <div className="mb-3 opacity-60">{icon}</div>}
      <p className="font-medium text-fg">{title}</p>
      {children && <div className="mt-1 text-sm">{children}</div>}
    </div>
  )
}
export const Spinner = ({ className, size = 18 }: { className?: string; size?: number }) => <Loader2 size={size} className={cn('animate-spin text-muted', className)} />
export const FullSpinner = () => <div className="h-full min-h-40 flex items-center justify-center"><Spinner size={28} /></div>

export const inputCls = 'w-full rounded-lg border border-line bg-surface2 px-3 py-2 text-sm outline-none focus:border-brand'

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6d6df5" /><stop offset="1" stopColor="#2dd4bf" /></linearGradient></defs>
      <rect width="64" height="64" rx="16" fill="url(#lg)" /><path d="M20 46V18h24v7H28v4h13v7H28v10z" fill="#fff" /><path d="M34 54l8-9 8 9z" fill="#fff" opacity=".9" /></svg>
  )
}
