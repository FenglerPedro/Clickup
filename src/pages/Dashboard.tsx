import { useMemo, useState } from 'react'
import { addDays, format, startOfDay } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { AlertTriangle, CheckCircle2, CircleDot, UserX } from 'lucide-react'
import { useWs } from '../lib/data'
import { Avatar } from '../components/ui'
import { cn, fmtDuration, PRIORITIES, todayStr, ymd } from '../lib/utils'
import { TaskRow, weekStart, sKey } from '../views/common'

function Bars({ rows, fmt }: { rows: { label: React.ReactNode; v: number; color: string }[]; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.v))
  return <div className="space-y-2">{rows.map((r, i) => <div key={i} className="flex items-center gap-2 text-sm"><div className="w-28 sm:w-36 truncate shrink-0">{r.label}</div><div className="flex-1 h-5 rounded bg-surface2 overflow-hidden"><div className="h-full rounded transition-all" style={{ width: `${(r.v / max) * 100}%`, background: r.color }} /></div><div className="w-14 text-right text-xs text-muted tabular-nums">{fmt ? fmt(r.v) : r.v}</div></div>)}{!rows.length && <p className="text-sm text-muted">Sem dados.</p>}</div>
}
const Card = ({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) => <section className={cn('rounded-2xl border border-line bg-surface p-4', className)}><h3 className="text-sm font-semibold mb-3">{title}</h3>{children}</section>

export default function Dashboard() {
  const ws = useWs(); const [space, setSpace] = useState('')
  const lists = new Set(ws.lists.filter((l) => !space || l.space_id === space).map((l) => l.id))
  const tasks = useMemo(() => ws.tasks.filter((t) => lists.has(t.list_id) && !t.archived && !t.parent_id), [ws.tasks, space, ws.lists])
  const open = tasks.filter((t) => !ws.isDone(t)); const today = todayStr()
  const overdue = open.filter((t) => t.due_date && t.due_date < today)
  const done30 = tasks.filter((t) => t.completed_at && new Date(t.completed_at) > addDays(new Date(), -30)).length
  const noOwner = open.filter((t) => !(ws.assigneesOf.get(t.id) ?? []).length).length

  const byStatus = useMemo(() => { const m = new Map<string, { name: string; color: string; n: number }>(); for (const t of tasks) { const s = ws.statusById.get(t.status_id ?? ''); const k = s ? sKey(s.name) : '_'; const c = m.get(k) ?? { name: s?.name ?? 'Sem status', color: s?.color ?? '#9ca3af', n: 0 }; c.n++; m.set(k, c) } return [...m.values()] }, [tasks])
  const weeks = useMemo(() => Array.from({ length: 8 }, (_, i) => { const s = addDays(weekStart(new Date()), (i - 7) * 7); const e = addDays(s, 7); return { label: format(s, 'd/MM', { locale: ptBR }), n: tasks.filter((t) => t.completed_at && new Date(t.completed_at) >= s && new Date(t.completed_at) < e).length } }), [tasks])
  const maxW = Math.max(1, ...weeks.map((w) => w.n))
  const weekStartD = startOfDay(weekStart(new Date()))
  const timeWeek = useMemo(() => { const m = new Map<string, number>(); for (const e of ws.timeEntries) if (e.ended_at && new Date(e.started_at) >= weekStartD) m.set(e.user_id, (m.get(e.user_id) ?? 0) + e.seconds); return [...m] }, [ws.timeEntries])
  const soon = open.filter((t) => t.due_date && t.due_date >= today).sort((a, b) => a.due_date!.localeCompare(b.due_date!)).slice(0, 6)

  const stat = (icon: React.ReactNode, label: string, v: number, tone = '') => <div className="rounded-2xl border border-line bg-surface p-4"><div className={cn('flex items-center gap-2 text-xs text-muted', tone)}>{icon}{label}</div><div className="text-3xl font-bold mt-1">{v}</div></div>
  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 pb-28 space-y-5">
      <div className="flex items-center gap-3"><h1 className="text-2xl font-bold flex-1">Dashboard</h1>
        <select value={space} onChange={(e) => setSpace(e.target.value)} className="rounded-lg border border-line bg-surface2 px-2 py-1.5 text-sm"><option value="">Todos os espaços</option>{ws.spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stat(<CircleDot size={14} />, 'Em aberto', open.length)}
        {stat(<AlertTriangle size={14} />, 'Atrasadas', overdue.length, overdue.length ? 'text-red-500' : '')}
        {stat(<CheckCircle2 size={14} />, 'Concluídas (30 dias)', done30)}
        {stat(<UserX size={14} />, 'Sem responsável', noOwner)}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Tarefas por status"><Bars rows={byStatus.map((s) => ({ label: s.name, v: s.n, color: s.color }))} /></Card>
        <Card title="Concluídas por semana">
          <div className="flex items-end gap-2 h-40">{weeks.map((w, i) => <div key={i} className="flex-1 flex flex-col items-center justify-end h-full gap-1"><span className="text-[11px] text-muted">{w.n || ''}</span><div className="w-full max-w-9 rounded-t bg-brand/80" style={{ height: `${(w.n / maxW) * 78}%`, minHeight: w.n ? 4 : 2, opacity: w.n ? 1 : 0.25 }} /><span className="text-[10px] text-muted">{w.label}</span></div>)}</div>
        </Card>
        <Card title="Abertas por responsável"><Bars rows={[...ws.people.map((p) => ({ label: <span className="flex items-center gap-2"><Avatar p={p} size={18} />{p.name.split(' ')[0]}</span>, v: open.filter((t) => (ws.assigneesOf.get(t.id) ?? []).includes(p.id)).length, color: p.color })), { label: <span className="text-muted">Sem responsável</span>, v: noOwner, color: '#9ca3af' }]} /></Card>
        <Card title="Abertas por prioridade"><Bars rows={PRIORITIES.slice().reverse().map((p) => ({ label: p.label, v: open.filter((t) => t.priority === p.v).length, color: p.color }))} /></Card>
        <Card title="Tempo registrado esta semana"><Bars rows={timeWeek.map(([u, s]) => ({ label: ws.profiles.get(u)?.name.split(' ')[0] ?? '—', v: s, color: ws.profiles.get(u)?.color ?? '#6366f1' }))} fmt={(n) => fmtDuration(n, true)} /></Card>
        <section className="rounded-2xl border border-line bg-surface overflow-hidden"><h3 className="text-sm font-semibold p-4 pb-2">Próximos prazos</h3>{soon.map((t) => <TaskRow key={t.id} t={t} showList />)}{!soon.length && <p className="p-4 pt-0 text-sm text-muted">Nenhum prazo futuro.</p>}</section>
      </div>
      {overdue.length > 0 && <section className="rounded-2xl border border-red-500/40 bg-surface overflow-hidden"><div className="px-4 py-3 text-sm font-semibold text-red-500 flex items-center gap-2 border-b border-line"><AlertTriangle size={14} />Atrasadas ({overdue.length})</div>{overdue.sort((a, b) => a.due_date!.localeCompare(b.due_date!)).slice(0, 15).map((t) => <TaskRow key={t.id} t={t} showList showStatus />)}</section>}
    </div>
  )
}
