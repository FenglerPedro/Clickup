import { ArrowDown, ArrowUp } from 'lucide-react'
import { useState } from 'react'
import { useWs } from '../lib/data'
import { useUi } from '../lib/ui'
import { AssigneePicker, DueField, PriorityPicker, StatusPicker, TagPicker } from '../components/pickers'
import { FieldInput } from '../components/TaskModal'
import { DoneCircle, QuickAdd, TaskBadges, sortTasks, type ViewProps } from './common'
import { Empty, TagChip } from '../components/ui'
import { cn, fmtDuration, fmtMinutes } from '../lib/utils'
import { Table2 } from 'lucide-react'
import type { Task } from '../lib/types'

export default function TableView(p: ViewProps) {
  const ws = useWs(); const ui = useUi()
  const [col, setCol] = useState<string>(''); const [asc, setAsc] = useState(true)
  const val = (t: Task): any => {
    switch (col) {
      case 'title': return t.title.toLowerCase()
      case 'status': return ws.statusById.get(t.status_id ?? '')?.position ?? 99
      case 'due': return t.due_date ?? '9999'
      case 'prio': return t.priority
      case 'est': return t.time_estimate ?? 0
      case 'time': return ws.timeByTask.get(t.id) ?? 0
      case 'list': return ws.listById.get(t.list_id)?.name ?? ''
      default: return 0
    }
  }
  const rows = col ? p.tasks.slice().sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * (asc ? 1 : -1) }) : sortTasks(p.tasks, p.filters.sort)
  const H = ({ id, children, cls }: { id?: string; children: any; cls?: string }) => (
    <th className={cn('text-left font-medium px-3 py-2 text-[11px] uppercase tracking-wide text-muted whitespace-nowrap bg-surface2/70', cls)}>
      {id ? <button className="inline-flex items-center gap-1 hover:text-fg" onClick={() => { col === id ? setAsc(!asc) : (setCol(id), setAsc(true)) }}>{children}{col === id && (asc ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}</button> : children}
    </th>)
  if (!rows.length && !p.defaultListId) return <Empty icon={<Table2 size={36} />} title="Nenhuma tarefa" />
  return (
    <div className="overflow-auto h-full pb-24">
      <table className="min-w-full text-sm border-separate border-spacing-0">
        <thead className="sticky top-0 z-10"><tr>
          <H id="title" cls="min-w-72 sticky left-0 z-20">Nome</H><H id="status">Status</H><H>Responsável</H><H id="due">Prazo</H><H id="prio">Prioridade</H><H>Tags</H><H id="est">Estimativa</H><H id="time">Tempo</H>{!p.defaultListId && <H id="list">Lista</H>}
          {ws.fields.map((f) => <H key={f.id}>{f.name}</H>)}
        </tr></thead>
        <tbody>
          {rows.map((t) => {
            const tags = (ws.tagsOf.get(t.id) ?? []).map((i) => ws.tagById.get(i)).filter(Boolean)
            const td = 'px-3 py-1.5 border-b border-line/70 whitespace-nowrap'
            return (
              <tr key={t.id} className="hover:bg-hover/60 group">
                <td className={cn(td, 'sticky left-0 bg-bg group-hover:bg-hover/90 z-[1] max-w-xs')}>
                  <div className="flex items-center gap-2"><DoneCircle t={t} size={16} /><button onClick={() => ui.openTask(t.id)} className={cn('truncate text-left hover:text-brand', ws.isDone(t) && 'line-through text-muted')}>{t.title}</button><TaskBadges t={t} /></div></td>
                <td className={td}><StatusPicker task={t} /></td>
                <td className={td}><AssigneePicker task={t} /></td>
                <td className={td}><DueField task={t} /></td>
                <td className={td}><PriorityPicker task={t} label /></td>
                <td className={td}><TagPicker task={t}><span className="flex gap-1 min-w-12">{tags.length ? tags.map((g) => <TagChip key={g!.id} t={g!} />) : <span className="text-muted text-xs">—</span>}</span></TagPicker></td>
                <td className={cn(td, 'text-muted')}>{fmtMinutes(t.time_estimate) || '—'}</td>
                <td className={cn(td, 'text-muted tabular-nums')}>{ws.timeByTask.get(t.id) ? fmtDuration(ws.timeByTask.get(t.id)!, true) : '—'}</td>
                {!p.defaultListId && <td className={cn(td, 'text-muted')}>{ws.listById.get(t.list_id)?.name}</td>}
                {ws.fields.map((f) => <td key={f.id} className={cn(td, 'min-w-36')}><FieldInput f={f} task={t} compact /></td>)}
              </tr>)
          })}
        </tbody>
      </table>
      <div className="max-w-md"><QuickAdd listId={p.defaultListId ?? p.scopeLists[0]?.id} placeholder="Nova tarefa" /></div>
    </div>
  )
}
