import { useState } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, Timer, Sun } from 'lucide-react'
import { useWs } from '../lib/data'
import { useAuth } from '../lib/auth'
import { Empty } from '../components/ui'
import { cn, fmtDuration, todayStr, ymd } from '../lib/utils'
import { TaskRow } from '../views/common'
import { addDays, startOfDay } from 'date-fns'
import type { Task } from '../lib/types'

export default function Home() {
  const ws = useWs(); const { user } = useAuth(); const [tab, setTab] = useState<'mine' | 'created' | 'unassigned'>('mine')
  const today = todayStr(); const week = ymd(addDays(new Date(), 7))
  const open = ws.tasks.filter((t) => !t.archived && !ws.isDone(t))
  const isMine = (t: Task) => (ws.assigneesOf.get(t.id) ?? []).includes(ws.me.id)
  const pool = tab === 'mine' ? open.filter(isMine) : tab === 'created' ? open.filter((t) => t.created_by === ws.me.id) : open.filter((t) => !(ws.assigneesOf.get(t.id) ?? []).length && !t.parent_id)
  const buckets: [string, string, Task[], boolean?][] = [
    ['over', 'Atrasadas', pool.filter((t) => t.due_date && t.due_date < today), true],
    ['today', 'Hoje', pool.filter((t) => t.due_date === today)],
    ['week', 'Próximos 7 dias', pool.filter((t) => t.due_date && t.due_date > today && t.due_date <= week)],
    ['later', 'Mais adiante', pool.filter((t) => t.due_date && t.due_date > week)],
    ['none', 'Sem prazo', pool.filter((t) => !t.due_date)],
  ]
  const mine = open.filter(isMine)
  const overdue = mine.filter((t) => t.due_date && t.due_date < today).length
  const dueToday = mine.filter((t) => t.due_date === today).length
  const doneWeek = ws.tasks.filter((t) => t.completed_at && isMine(t) && new Date(t.completed_at) > startOfDay(addDays(new Date(), -7))).length
  const trackedToday = ws.timeEntries.filter((e) => e.user_id === ws.me.id && e.ended_at && e.started_at.slice(0, 10) === today).reduce((a, e) => a + e.seconds, 0)
  const h = new Date().getHours(); const greet = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'

  const stat = (icon: React.ReactNode, label: string, v: string | number, tone?: string) => (
    <div className="rounded-xl border border-line bg-surface p-3 sm:p-4"><div className={cn('flex items-center gap-2 text-xs text-muted', tone)}>{icon}{label}</div><div className="text-2xl font-bold mt-1">{v}</div></div>
  )
  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 pb-28 space-y-6">
      <div><h1 className="text-2xl font-bold flex items-center gap-2"><Sun size={22} className="text-amber-500" />{greet}, {user?.name.split(' ')[0]}!</h1><p className="text-muted text-sm mt-1">Aqui está o seu dia no {ws.ws?.name}.</p></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stat(<AlertTriangle size={14} />, 'Atrasadas', overdue, overdue ? 'text-red-500' : '')}
        {stat(<CalendarClock size={14} />, 'Para hoje', dueToday)}
        {stat(<CheckCircle2 size={14} />, 'Concluídas (7 dias)', doneWeek)}
        {stat(<Timer size={14} />, 'Tempo hoje', fmtDuration(trackedToday, true) || '0m')}
      </div>
      <div>
        <div className="flex gap-1 mb-3 border-b border-line overflow-x-auto">
          {([['mine', 'Atribuídas a mim'], ['created', 'Criadas por mim'], ['unassigned', 'Sem responsável']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={cn('px-3 py-2 text-sm border-b-2 whitespace-nowrap', tab === k ? 'border-brand text-brand font-medium' : 'border-transparent text-muted')}>{l}</button>))}
        </div>
        {!pool.length && <Empty icon={<CheckCircle2 size={36} />} title="Tudo em dia!">Nenhuma tarefa aberta nesta visão.</Empty>}
        {buckets.map(([k, label, ts, bad]) => ts.length > 0 && (
          <section key={k} className="mb-4 rounded-xl border border-line bg-surface overflow-hidden">
            <div className={cn('px-3 py-2 text-sm font-semibold flex items-center gap-2 border-b border-line', bad && 'text-red-500')}>{label}<span className="text-xs text-muted font-normal">{ts.length}</span></div>
            {ts.sort((a, b) => (a.due_date ?? '9').localeCompare(b.due_date ?? '9') || b.priority - a.priority).map((t) => <TaskRow key={t.id} t={t} showStatus showList />)}
          </section>))}
      </div>
    </div>
  )
}
