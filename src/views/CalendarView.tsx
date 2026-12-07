import { useState } from 'react'
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useWs } from '../lib/data'
import { useUi } from '../lib/ui'
import { Button, IconBtn } from '../components/ui'
import { cn, todayStr, ymd } from '../lib/utils'
import { TaskRow, type ViewProps } from './common'
import type { Task } from '../lib/types'

function Chip({ t }: { t: Task }) {
  const ws = useWs(); const ui = useUi(); const d = useDraggable({ id: t.id })
  const c = ws.statusById.get(t.status_id ?? '')?.color ?? '#9ca3af'
  return (
    <div ref={d.setNodeRef} {...d.attributes} {...d.listeners} onClick={(e) => { e.stopPropagation(); ui.openTask(t.id) }} style={{ borderLeftColor: c, opacity: d.isDragging ? 0.4 : 1, touchAction: 'manipulation' }}
      className={cn('truncate rounded border-l-[3px] bg-surface2 px-1.5 py-0.5 text-[11px] cursor-pointer hover:bg-hover', ws.isDone(t) && 'line-through text-muted')}>{t.title}</div>
  )
}

function Day({ day, cur, tasks, selected, onSelect }: { day: Date; cur: boolean; tasks: Task[]; selected: boolean; onSelect: () => void }) {
  const ws = useWs(); const ui = useUi(); const id = ymd(day); const { setNodeRef, isOver } = useDroppable({ id: 'day:' + id })
  const today = id === todayStr()
  return (
    <div ref={setNodeRef} onClick={onSelect} className={cn('min-h-16 md:min-h-28 border-b border-r border-line p-1 flex flex-col gap-0.5 cursor-pointer group', !cur && 'bg-surface2/40 text-muted', isOver && 'bg-brand-soft', selected && 'ring-2 ring-inset ring-brand/60')}>
      <div className="flex items-center justify-between">
        <span className={cn('text-xs size-6 flex items-center justify-center rounded-full', today && 'bg-brand text-brand-fg font-bold')}>{day.getDate()}</span>
        {ws.canWrite && <button onClick={(e) => { e.stopPropagation(); ui.newTask({ due: id }) }} className="hidden md:block opacity-0 group-hover:opacity-100 text-muted hover:text-brand"><Plus size={14} /></button>}
      </div>
      <div className="hidden md:flex flex-col gap-0.5">{tasks.slice(0, 3).map((t) => <Chip key={t.id} t={t} />)}{tasks.length > 3 && <span className="text-[11px] text-muted px-1">+{tasks.length - 3} mais</span>}</div>
      {tasks.length > 0 && <div className="md:hidden flex gap-0.5 flex-wrap px-1">{tasks.slice(0, 4).map((t) => <span key={t.id} className="size-1.5 rounded-full" style={{ background: ws.statusById.get(t.status_id ?? '')?.color ?? '#9ca3af' }} />)}</div>}
    </div>
  )
}

export default function CalendarView(p: ViewProps) {
  const ws = useWs(); const ui = useUi(); const [month, setMonth] = useState(startOfMonth(new Date())); const [sel, setSel] = useState(todayStr())
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }))
  const days = eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) })
  const by = new Map<string, Task[]>()
  for (const t of p.tasks) if (t.due_date) (by.get(t.due_date) ?? by.set(t.due_date, []).get(t.due_date)!).push(t)
  const noDate = p.tasks.filter((t) => !t.due_date && !ws.isDone(t))
  const onEnd = (e: DragEndEvent) => {
    const t = ws.taskById.get(String(e.active.id)); const o = e.over?.id ? String(e.over.id) : ''
    if (t && o.startsWith('day:') && ws.canWrite) { const nd = o.slice(4); if (nd !== t.due_date) { const patch: Partial<Task> = { due_date: nd }; if (t.start_date && t.due_date) { const shift = (new Date(nd).getTime() - new Date(t.due_date).getTime()); patch.start_date = ymd(new Date(new Date(t.start_date).getTime() + shift)) } ws.updateTask(t.id, patch) } }
  }
  return (
    <DndContext sensors={sensors} onDragEnd={onEnd}>
      <div className="p-3 sm:p-4 pb-24 space-y-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold capitalize flex-1">{format(month, "MMMM 'de' yyyy", { locale: ptBR })}</h2>
          <Button size="sm" variant="outline" onClick={() => { setMonth(startOfMonth(new Date())); setSel(todayStr()) }}>Hoje</Button>
          <IconBtn onClick={() => setMonth(addMonths(month, -1))} title="Mês anterior"><ChevronLeft size={18} /></IconBtn>
          <IconBtn onClick={() => setMonth(addMonths(month, 1))} title="Próximo mês"><ChevronRight size={18} /></IconBtn>
        </div>
        <div className="rounded-xl border-l border-t border-line overflow-hidden bg-surface">
          <div className="grid grid-cols-7">{['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => <div key={d} className="text-center text-[11px] uppercase text-muted py-1.5 border-b border-r border-line">{d}</div>)}</div>
          <div className="grid grid-cols-7">{days.map((d) => <Day key={d.toISOString()} day={d} cur={isSameMonth(d, month)} tasks={by.get(ymd(d)) ?? []} selected={sel === ymd(d)} onSelect={() => setSel(ymd(d))} />)}</div>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="px-3 py-2 text-sm font-medium border-b border-line flex items-center">{format(new Date(sel + 'T00:00:00'), "EEEE, d 'de' MMMM", { locale: ptBR })}
              {ws.canWrite && <Button size="sm" variant="ghost" className="ml-auto" onClick={() => ui.newTask({ due: sel })}><Plus size={12} />Tarefa</Button>}</div>
            {(by.get(sel) ?? []).map((t) => <TaskRow key={t.id} t={t} showStatus showList />)}
            {!(by.get(sel) ?? []).length && <p className="p-4 text-sm text-muted">Nada para este dia.</p>}
          </div>
          {noDate.length > 0 && <div className="rounded-xl border border-line bg-surface overflow-hidden"><div className="px-3 py-2 text-sm font-medium border-b border-line">Sem data ({noDate.length}) <span className="text-xs text-muted font-normal">— arraste para o calendário</span></div>
            <div className="p-2 flex flex-col gap-1 max-h-72 overflow-y-auto">{noDate.slice(0, 40).map((t) => <Chip key={t.id} t={t} />)}</div></div>}
        </div>
      </div>
    </DndContext>
  )
}
