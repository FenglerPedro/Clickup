import { useMemo, type ReactNode } from 'react'
import { GitBranch, ListChecks, Ban, Repeat, Check, Play } from 'lucide-react'
import { useWs, type WsCtx } from '../lib/data'
import { useUi } from '../lib/ui'
import type { List, Task, Status } from '../lib/types'
import { AssigneePicker, DueField, PriorityPicker, StatusPicker } from '../components/pickers'
import { StatusPill, TagChip } from '../components/ui'
import { cn, fmtMinutes, prio, todayStr } from '../lib/utils'
import { addDays, endOfWeek, format } from 'date-fns'

export interface Filters {
  q: string; assignee: string; prio: number; status: string; tag: string
  showDone: boolean; showSubs: boolean; group: string; sort: string
}
export const DEFAULT_FILTERS: Filters = { q: '', assignee: '', prio: -1, status: '', tag: '', showDone: true, showSubs: false, group: 'status', sort: 'manual' }

export interface StatusGroup { key: string; name: string; color: string; type: Status['type'] }
export interface ViewProps {
  tasks: Task[]            // já filtradas
  allInScope: Task[]       // todas do escopo (para contagens)
  filters: Filters
  setFilters: (f: Filters) => void
  defaultListId?: string
  scopeLists: List[]
  groups: StatusGroup[]
}

export const sKey = (name: string) => name.trim().toLowerCase()

/** status equivalente (mesmo nome → mesmo tipo → primeiro) no espaço da tarefa */
export function statusFor(ws: WsCtx, t: Task, g: StatusGroup): string | null {
  const sts = ws.statusesForTask(t)
  return (sts.find((s) => sKey(s.name) === g.key) ?? sts.find((s) => s.type === g.type) ?? sts[0])?.id ?? null
}

export function sortTasks(ts: Task[], sort: string) {
  const a = ts.slice()
  const due = (t: Task) => t.due_date ?? '9999-12-31'
  switch (sort) {
    case 'due': return a.sort((x, y) => due(x).localeCompare(due(y)) || x.position - y.position)
    case 'prio': return a.sort((x, y) => (y.priority || 0) - (x.priority || 0) || x.position - y.position)
    case 'created': return a.sort((x, y) => y.created_at.localeCompare(x.created_at))
    case 'title': return a.sort((x, y) => x.title.localeCompare(y.title, 'pt-BR'))
    default: return a.sort((x, y) => x.position - y.position)
  }
}

export interface Group { key: string; label: ReactNode; color?: string; tasks: Task[]; status?: StatusGroup; prio?: number; user?: string | null }

export function useGrouped(tasks: Task[], groupBy: string, sort: string, groups: StatusGroup[], forceStatus = false): Group[] {
  const ws = useWs()
  return useMemo(() => {
    const by = forceStatus && !['status', 'priority', 'assignee'].includes(groupBy) ? 'status' : groupBy
    const sorted = sortTasks(tasks, sort)
    if (by === 'none') return [{ key: 'all', label: 'Tarefas', tasks: sorted }]
    if (by === 'status') {
      const m = new Map<string, Task[]>(groups.map((g) => [g.key, []]))
      for (const t of sorted) { const s = t.status_id ? ws.statusById.get(t.status_id) : undefined; const k = s ? sKey(s.name) : '_none'; (m.get(k) ?? m.set(k, []).get(k)!).push(t) }
      return [...m.entries()].filter(([k, v]) => v.length || groups.some((g) => g.key === k)).map(([k, v]) => { const g = groups.find((x) => x.key === k); return { key: k, label: <StatusPill s={g ? { name: g.name, color: g.color } : null} />, color: g?.color, tasks: v, status: g } })
    }
    if (by === 'priority') return [4, 3, 2, 1, 0].map((p) => ({ key: 'p' + p, label: <span className="text-sm font-medium" style={{ color: prio(p).color }}>{prio(p).label}</span>, tasks: sorted.filter((t) => t.priority === p), prio: p }))
    if (by === 'assignee') {
      const out: Group[] = ws.people.map((p) => ({ key: p.id, label: <span className="text-sm font-medium">{p.name}</span>, tasks: sorted.filter((t) => (ws.assigneesOf.get(t.id) ?? []).includes(p.id)), user: p.id }))
      out.push({ key: 'none', label: <span className="text-sm font-medium text-muted">Sem responsável</span>, tasks: sorted.filter((t) => !(ws.assigneesOf.get(t.id) ?? []).length), user: null })
      return out
    }
    if (by === 'list') {
      const ls = [...new Set(sorted.map((t) => t.list_id))]
      return ls.map((id) => ({ key: id, label: <span className="text-sm font-medium">{ws.listById.get(id)?.name}</span>, tasks: sorted.filter((t) => t.list_id === id) }))
    }
    // due
    const today = todayStr(); const eow = format(endOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd')
    const B = [
      ['over', 'Atrasadas', (t: Task) => !!t.due_date && t.due_date < today],
      ['today', 'Hoje', (t: Task) => t.due_date === today],
      ['week', 'Esta semana', (t: Task) => !!t.due_date && t.due_date > today && t.due_date <= eow],
      ['later', 'Depois', (t: Task) => !!t.due_date && t.due_date > eow],
      ['none', 'Sem prazo', (t: Task) => !t.due_date],
    ] as const
    return B.map(([k, l, f]) => ({ key: k, label: <span className={cn('text-sm font-medium', k === 'over' && 'text-red-500')}>{l}</span>, tasks: sorted.filter(f) }))
  }, [tasks, groupBy, sort, groups, ws.statusById, ws.assigneesOf, ws.people, forceStatus])
}

/** aplica o "drop" num grupo (muda status/prioridade/responsável) */
export async function applyGroupDrop(ws: WsCtx, t: Task, g: Group, extra: Partial<Task> = {}) {
  if (g.status) await ws.updateTask(t.id, { status_id: statusFor(ws, t, g.status), ...extra })
  else if (g.prio !== undefined) await ws.updateTask(t.id, { priority: g.prio, ...extra })
  else if (g.user !== undefined) { await ws.setAssignees(t.id, g.user ? [g.user] : []); if (Object.keys(extra).length) await ws.updateTask(t.id, extra) }
  else if (Object.keys(extra).length) await ws.updateTask(t.id, extra)
}

export function toggleDone(ws: WsCtx, t: Task) {
  const sts = ws.statusesForTask(t)
  const target = ws.isDone(t) ? sts.find((s) => s.type === 'open') ?? sts[0] : sts.find((s) => s.type === 'done') ?? sts[sts.length - 1]
  if (target) ws.updateTask(t.id, { status_id: target.id })
}

export function DoneCircle({ t, size = 18 }: { t: Task; size?: number }) {
  const ws = useWs(); const s = t.status_id ? ws.statusById.get(t.status_id) : undefined; const done = ws.isDone(t)
  return (
    <button disabled={!ws.canWrite} onClick={(e) => { e.stopPropagation(); toggleDone(ws, t) }} title={done ? 'Reabrir' : 'Concluir'}
      className="shrink-0 rounded-full border-2 flex items-center justify-center transition" style={{ width: size, height: size, borderColor: done ? '#22c55e' : s?.color ?? '#9ca3af', background: done ? '#22c55e' : 'transparent', color: '#fff' }}>
      {done && <Check size={size * 0.6} strokeWidth={4} />}
    </button>
  )
}

export function TaskBadges({ t }: { t: Task }) {
  const ws = useWs()
  const subs = (ws.subtasksOf.get(t.id) ?? []).filter((s) => !s.archived); const sd = subs.filter((s) => ws.isDone(s)).length
  const cp = ws.checkProgress.get(t.id)
  const blocked = (ws.blockedBy.get(t.id) ?? []).some((id) => { const b = ws.taskById.get(id); return b && !ws.isDone(b) })
  return (
    <>
      {subs.length > 0 && <span className="inline-flex items-center gap-0.5 text-[11px] text-muted"><GitBranch size={11} />{sd}/{subs.length}</span>}
      {cp && cp.total > 0 && <span className="inline-flex items-center gap-0.5 text-[11px] text-muted"><ListChecks size={11} />{cp.done}/{cp.total}</span>}
      {blocked && <span title="Bloqueada" className="text-red-500"><Ban size={12} /></span>}
      {t.recurrence && <span title="Recorrente" className="text-muted"><Repeat size={11} /></span>}
    </>
  )
}

export function TaskRow({ t, showStatus = false, showList = false, depth = 0 }: { t: Task; showStatus?: boolean; showList?: boolean; depth?: number }) {
  const ws = useWs(); const ui = useUi()
  const done = ws.isDone(t)
  const tags = (ws.tagsOf.get(t.id) ?? []).map((i) => ws.tagById.get(i)).filter(Boolean)
  const parent = t.parent_id ? ws.taskById.get(t.parent_id) : null
  return (
    <div onClick={() => ui.openTask(t.id)} className="group flex items-center gap-2.5 px-3 py-2 border-b border-line/70 hover:bg-hover/70 cursor-pointer" style={{ paddingLeft: 12 + depth * 20 }}>
      <DoneCircle t={t} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn('truncate text-sm', done && 'line-through text-muted')}>{t.title}</span>
          <TaskBadges t={t} />
          <span className="hidden md:flex items-center gap-1">{tags.slice(0, 3).map((g) => <TagChip key={g!.id} t={g!} />)}</span>
        </div>
        {(showList || parent) && <div className="text-[11px] text-muted truncate">{parent ? `↳ ${parent.title}` : ''}{showList && !parent ? ws.listById.get(t.list_id)?.name : ''}</div>}
        <div className="md:hidden flex items-center gap-2 mt-1 flex-wrap">
          {showStatus && <StatusPicker task={t} />}<DueField task={t} /><PriorityPicker task={t} />
        </div>
      </div>
      {t.time_estimate ? <span className="hidden lg:block text-xs text-muted w-14 text-right">{fmtMinutes(t.time_estimate)}</span> : <span className="hidden lg:block w-14" />}
      {showStatus && <span className="hidden md:block w-32"><StatusPicker task={t} /></span>}
      <span className="hidden md:block w-28"><DueField task={t} /></span>
      <span className="hidden md:block w-5"><PriorityPicker task={t} /></span>
      <span className="shrink-0"><AssigneePicker task={t} size={22} /></span>
      {ws.canWrite && <button title="Iniciar timer" onClick={(e) => { e.stopPropagation(); ws.running?.task_id === t.id ? ws.stopTimer() : ws.startTimer(t.id) }} className={cn('hidden sm:block text-muted hover:text-brand', ws.running?.task_id === t.id ? 'text-red-500' : 'opacity-0 group-hover:opacity-100')}><Play size={14} fill="currentColor" /></button>}
    </div>
  )
}

/** campo de "adicionar tarefa" inline */
export function QuickAdd({ listId, statusId, extra, placeholder = 'Adicionar tarefa…' }: { listId?: string; statusId?: string; extra?: Partial<Task>; placeholder?: string }) {
  const ws = useWs()
  if (!ws.canWrite || !listId) return null
  return (
    <input placeholder={'+ ' + placeholder} className="w-full bg-transparent px-4 py-2 text-sm outline-none placeholder:text-muted hover:bg-hover/50 focus:bg-hover/50"
      onKeyDown={async (e) => {
        if (e.key !== 'Enter') return
        const el = e.currentTarget; const v = el.value.trim(); if (!v) return; el.value = ''
        await ws.addTask(listId, v, { ...(statusId ? { status_id: statusId } : {}), ...extra })
      }} />
  )
}

export const weekStart = (d: Date) => addDays(d, -((d.getDay() + 6) % 7))
