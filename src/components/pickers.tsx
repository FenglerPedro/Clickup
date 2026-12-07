import { useRef, useState, type ReactNode } from 'react'
import { Check, Plus, Search, Calendar, X } from 'lucide-react'
import { useWs } from '../lib/data'
import { Avatar, AvatarStack, inputCls, Popover, PriorityFlag, StatusPill, TagChip } from './ui'
import { cn, fmtDate, isOverdue, PALETTE, PRIORITIES, todayStr } from '../lib/utils'
import type { Task } from '../lib/types'

export function StatusPicker({ task, children }: { task: Task; children?: ReactNode }) {
  const ws = useWs()
  const cur = task.status_id ? ws.statusById.get(task.status_id) : undefined
  const trigger = children ?? <StatusPill s={cur} />
  if (!ws.canWrite) return <>{trigger}</>
  return (
    <Popover width={220} button={({ toggle }) => <span onClick={(e) => { e.stopPropagation(); toggle() }} className="cursor-pointer inline-flex max-w-full">{trigger}</span>}>
      {(close) => <div className="py-1">{ws.statusesForTask(task).map((s) => (
        <button key={s.id} onClick={(e) => { e.stopPropagation(); close(); ws.updateTask(task.id, { status_id: s.id }) }} className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-hover text-left">
          <span className="size-2.5 rounded-full" style={{ background: s.color }} /><span className="flex-1">{s.name}</span>{s.id === task.status_id && <Check size={14} className="text-brand" />}
        </button>))}</div>}
    </Popover>
  )
}

export function PriorityPicker({ task, label = false }: { task: Task; label?: boolean }) {
  const ws = useWs()
  const trig = <PriorityFlag v={task.priority} label={label} />
  if (!ws.canWrite) return trig
  return (
    <Popover width={190} button={({ toggle }) => <span onClick={(e) => { e.stopPropagation(); toggle() }} className="cursor-pointer inline-flex">{trig}</span>}>
      {(close) => <div className="py-1">{PRIORITIES.slice().reverse().map((p) => (
        <button key={p.v} onClick={(e) => { e.stopPropagation(); close(); ws.updateTask(task.id, { priority: p.v }) }} className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-hover text-left">
          <PriorityFlag v={p.v} /><span className="flex-1">{p.label}</span>{p.v === task.priority && <Check size={14} className="text-brand" />}
        </button>))}</div>}
    </Popover>
  )
}

export function AssigneePicker({ task, size = 22, max = 3, showEmpty = true }: { task: Task; size?: number; max?: number; showEmpty?: boolean }) {
  const ws = useWs()
  const ids = ws.assigneesOf.get(task.id) ?? []
  const people = ids.map((i) => ws.profiles.get(i)!).filter(Boolean)
  const [q, setQ] = useState('')
  const trig = people.length ? <AvatarStack people={people} size={size} max={max} /> : showEmpty ? <span className="inline-flex items-center justify-center rounded-full border border-dashed border-line text-muted" style={{ width: size, height: size }}><Plus size={size * 0.55} /></span> : null
  if (!ws.canWrite) return trig
  return (
    <Popover width={240} button={({ toggle }) => <span onClick={(e) => { e.stopPropagation(); toggle() }} className="cursor-pointer inline-flex">{trig ?? <span className="text-muted text-xs">—</span>}</span>}>
      {() => (
        <div>
          <div className="p-2 border-b border-line"><input autoFocus placeholder="Buscar pessoa…" value={q} onChange={(e) => setQ(e.target.value)} className={inputCls} /></div>
          <div className="py-1 max-h-64 overflow-y-auto">
            {ws.people.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).map((p) => {
              const on = ids.includes(p.id)
              return (
                <button key={p.id} onClick={(e) => { e.stopPropagation(); ws.setAssignees(task.id, on ? ids.filter((x) => x !== p.id) : [...ids, p.id]) }} className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-hover text-left">
                  <Avatar p={p} size={22} /><span className="flex-1 truncate">{p.name}</span>{on && <Check size={14} className="text-brand" />}
                </button>)
            })}
          </div>
        </div>)}
    </Popover>
  )
}

export function TagPicker({ task, children }: { task: Task; children: ReactNode }) {
  const ws = useWs()
  const ids = ws.tagsOf.get(task.id) ?? []
  const [q, setQ] = useState('')
  const create = async () => {
    const name = q.trim(); if (!name) return
    const [t] = await ws.db.insert('tags', { workspace_id: ws.wsId, name, color: PALETTE[ws.tags.length % PALETTE.length] })
    await ws.setTags(task.id, [...ids, t.id]); setQ('')
  }
  if (!ws.canWrite) return <>{children}</>
  return (
    <Popover width={250} button={({ toggle }) => <span onClick={(e) => { e.stopPropagation(); toggle() }} className="cursor-pointer inline-flex">{children}</span>}>
      {() => (
        <div>
          <div className="p-2 border-b border-line"><input autoFocus placeholder="Buscar ou criar tag…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { const m = ws.tags.find((t) => t.name.toLowerCase() === q.trim().toLowerCase()); m ? (ws.setTags(task.id, ids.includes(m.id) ? ids : [...ids, m.id]), setQ('')) : create() } }} className={inputCls} /></div>
          <div className="py-1 max-h-60 overflow-y-auto">
            {ws.tags.filter((t) => t.name.toLowerCase().includes(q.toLowerCase())).map((t) => (
              <button key={t.id} onClick={() => ws.setTags(task.id, ids.includes(t.id) ? ids.filter((x) => x !== t.id) : [...ids, t.id])} className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-hover text-left">
                <TagChip t={t} /><span className="flex-1" />{ids.includes(t.id) && <Check size={14} className="text-brand" />}
              </button>))}
            {q.trim() && !ws.tags.some((t) => t.name.toLowerCase() === q.trim().toLowerCase()) && <button onClick={create} className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-hover"><Plus size={14} /> Criar "{q.trim()}"</button>}
          </div>
        </div>)}
    </Popover>
  )
}

/** Campo de data com seletor nativo, com texto amigável */
export function DateField({ value, onChange, placeholder = 'Sem data', overdue, className, disabled }: { value: string | null; onChange: (v: string | null) => void; placeholder?: string; overdue?: boolean; className?: string; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <span className={cn('relative inline-flex items-center gap-1 text-xs', overdue ? 'text-red-500' : value ? 'text-fg' : 'text-muted', className)} onClick={(e) => e.stopPropagation()}>
      <button type="button" disabled={disabled} className="inline-flex items-center gap-1 hover:text-brand" onClick={() => { try { ref.current?.showPicker() } catch { ref.current?.focus() } }}>
        <Calendar size={13} />{value ? fmtDate(value) : placeholder}
      </button>
      <input ref={ref} type="date" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} className="absolute left-0 top-full w-0 h-0 opacity-0 pointer-events-none" tabIndex={-1} />
      {value && !disabled && <button type="button" onClick={() => onChange(null)} className="text-muted hover:text-fg"><X size={11} /></button>}
    </span>
  )
}

export function DueField({ task }: { task: Task }) {
  const ws = useWs()
  return <DateField value={task.due_date} disabled={!ws.canWrite} overdue={isOverdue(task.due_date, ws.isDone(task))} onChange={(v) => ws.updateTask(task.id, { due_date: v })} />
}

export function TaskPicker({ exclude, onPick, children }: { exclude: string[]; onPick: (id: string) => void; children: ReactNode }) {
  const ws = useWs(); const [q, setQ] = useState('')
  const list = ws.tasks.filter((t) => !t.archived && !exclude.includes(t.id) && (t.title.toLowerCase().includes(q.toLowerCase()) || String(t.num) === q.replace('#', ''))).slice(0, 30)
  return (
    <Popover width={320} button={({ toggle }) => <span onClick={toggle} className="inline-flex">{children}</span>}>
      {(close) => (
        <div>
          <div className="p-2 border-b border-line flex items-center gap-2"><Search size={14} className="text-muted" /><input autoFocus placeholder="Buscar tarefa…" value={q} onChange={(e) => setQ(e.target.value)} className="flex-1 bg-transparent outline-none text-sm" /></div>
          <div className="py-1 max-h-64 overflow-y-auto">
            {list.map((t) => <button key={t.id} onClick={() => { close(); onPick(t.id) }} className="w-full text-left px-3 py-2 text-sm hover:bg-hover"><div className="truncate">{t.title}</div><div className="text-[11px] text-muted">#{t.num} · {ws.listById.get(t.list_id)?.name}</div></button>)}
            {!list.length && <p className="p-3 text-sm text-muted">Nenhuma tarefa.</p>}
          </div>
        </div>)}
    </Popover>
  )
}
