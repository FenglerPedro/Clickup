import { useMemo, useState } from 'react'
import { addDays, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useWs } from '../lib/data'
import { Avatar } from '../components/ui'
import { cn, toDate, ymd } from '../lib/utils'
import { TaskRow, weekStart, type ViewProps } from './common'
import type { Task } from '../lib/types'

const WEEKS = 8
export default function WorkloadView(p: ViewProps) {
  const ws = useWs()
  const [cap, setCap] = useState(40)
  const [sel, setSel] = useState<{ u: string | null; w: number } | null>(null)
  const start = weekStart(new Date())
  const weeks = Array.from({ length: WEEKS }, (_, i) => addDays(start, i * 7))
  const open = p.tasks.filter((t) => !ws.isDone(t) && !t.archived)
  const bucket = (t: Task) => { const d = toDate(t.due_date ?? t.start_date); if (!d) return -2; const i = Math.floor((d.getTime() - start.getTime()) / (7 * 864e5)); return i < 0 ? -1 : i >= WEEKS ? WEEKS : i }

  const rows = useMemo(() => {
    const users: (string | null)[] = [...ws.people.map((u) => u.id), null]
    return users.map((u) => {
      const mine = open.filter((t) => { const a = ws.assigneesOf.get(t.id) ?? []; return u ? a.includes(u) : !a.length })
      const cells = Array.from({ length: WEEKS + 3 }, () => ({ h: 0, n: 0, tasks: [] as Task[] }))
      for (const t of mine) {
        const b = bucket(t); const idx = b === -2 ? WEEKS + 2 : b === -1 ? WEEKS : b === WEEKS ? WEEKS + 1 : b
        const share = (t.time_estimate ?? 0) / 60 / Math.max(1, (ws.assigneesOf.get(t.id) ?? []).length)
        cells[idx].h += share; cells[idx].n++; cells[idx].tasks.push(t)
      }
      return { u, cells, total: mine.length }
    })
  }, [open, ws.people, ws.assigneesOf])

  const tone = (h: number) => (h === 0 ? '' : h / cap < 0.7 ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : h / cap <= 1 ? 'bg-amber-500/25 text-amber-600 dark:text-amber-400' : 'bg-red-500/25 text-red-500')
  const labels = ['Atrasadas', ...weeks.map((w) => format(w, "d MMM", { locale: ptBR })), 'Depois', 'Sem data']
  const order = [WEEKS, ...Array.from({ length: WEEKS }, (_, i) => i), WEEKS + 1, WEEKS + 2]
  const selTasks = sel ? rows.find((r) => r.u === sel.u)?.cells[sel.w].tasks ?? [] : []

  return (
    <div className="p-4 pb-24 space-y-4">
      <div className="flex items-center gap-2 text-sm"><span className="text-muted">Capacidade semanal</span>
        <input type="number" value={cap} min={1} onChange={(e) => setCap(Math.max(1, +e.target.value))} className="w-16 rounded-md border border-line bg-surface2 px-2 py-1" /><span className="text-muted">horas · baseado na estimativa e no prazo das tarefas abertas</span></div>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="min-w-full text-sm border-separate border-spacing-0">
          <thead><tr><th className="sticky left-0 bg-surface2 z-10 text-left px-3 py-2 text-[11px] uppercase text-muted">Pessoa</th>
            {labels.map((l) => <th key={l} className="px-2 py-2 text-[11px] uppercase text-muted bg-surface2 whitespace-nowrap">{l}</th>)}</tr></thead>
          <tbody>{rows.map((r) => {
            const person = r.u ? ws.profiles.get(r.u) : null
            return (
              <tr key={r.u ?? 'none'}>
                <td className="sticky left-0 bg-surface px-3 py-2 border-t border-line whitespace-nowrap"><div className="flex items-center gap-2"><Avatar p={person} size={24} /><span>{person?.name ?? 'Sem responsável'}</span><span className="text-xs text-muted">({r.total})</span></div></td>
                {order.map((ci, k) => { const c = r.cells[ci]; const on = sel?.u === r.u && sel.w === ci
                  return <td key={k} className="border-t border-line p-1"><button onClick={() => setSel(c.n ? { u: r.u, w: ci } : null)} className={cn('w-full min-w-14 rounded-md px-2 py-1.5 text-xs text-center', tone(c.h), !c.h && c.n > 0 && 'bg-surface2 text-muted', on && 'ring-2 ring-brand')}>{c.n ? <><b>{c.h ? Math.round(c.h * 10) / 10 + 'h' : '—'}</b><div className="opacity-70">{c.n} tar.</div></> : ''}</button></td> })}
              </tr>)
          })}</tbody>
        </table>
      </div>
      {sel && <div className="rounded-xl border border-line bg-surface overflow-hidden"><div className="px-3 py-2 text-sm font-medium border-b border-line">{selTasks.length} tarefa(s)</div>{selTasks.map((t) => <TaskRow key={t.id} t={t} showStatus showList />)}</div>}
    </div>
  )
}
