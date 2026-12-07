import { useState } from 'react'
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, pointerWithin, rectIntersection, type DragEndEvent, type DragStartEvent, type CollisionDetection } from '@dnd-kit/core'
import { GitBranch, Plus } from 'lucide-react'
import { useWs } from '../lib/data'
import { useUi } from '../lib/ui'
import type { Task } from '../lib/types'
import { applyGroupDrop, DoneCircle, QuickAdd, statusFor, TaskBadges, useGrouped, type Group, type ViewProps } from './common'
import { AssigneePicker, DueField, PriorityPicker } from '../components/pickers'
import { TagChip } from '../components/ui'
import { between, cn } from '../lib/utils'

export function Card({ t, overlay }: { t: Task; overlay?: boolean }) {
  const ws = useWs(); const ui = useUi()
  const tags = (ws.tagsOf.get(t.id) ?? []).map((i) => ws.tagById.get(i)).filter(Boolean)
  const done = ws.isDone(t)
  return (
    <div onClick={() => !overlay && ui.openTask(t.id)} className={cn('rounded-xl border border-line bg-surface p-3 shadow-sm cursor-pointer hover:border-brand/60 select-none', overlay && 'shadow-2xl rotate-2')}>
      {tags.length > 0 && <div className="flex flex-wrap gap-1 mb-1.5">{tags.map((g) => <TagChip key={g!.id} t={g!} />)}</div>}
      <div className="flex gap-2"><DoneCircle t={t} size={16} /><p className={cn('text-sm leading-snug flex-1', done && 'line-through text-muted')}>{t.title}</p></div>
      <div className="flex items-center gap-2 mt-2.5 flex-wrap"><DueField task={t} /><PriorityPicker task={t} /><TaskBadges t={t} /><span className="flex-1" /><AssigneePicker task={t} size={20} showEmpty={false} /></div>
    </div>
  )
}

function DCard({ t }: { t: Task }) {
  const drag = useDraggable({ id: t.id }); const drop = useDroppable({ id: 'card:' + t.id })
  return (
    <div ref={(el) => { drag.setNodeRef(el); drop.setNodeRef(el) }} {...drag.attributes} {...drag.listeners} style={{ opacity: drag.isDragging ? 0.35 : 1, touchAction: 'manipulation' }}
      className={cn(drop.isOver && 'ring-2 ring-brand/50 rounded-xl')}>
      <Card t={t} />
    </div>
  )
}

function Column({ g, p }: { g: Group; p: ViewProps }) {
  const ws = useWs(); const { setNodeRef, isOver } = useDroppable({ id: 'col:' + g.key })
  const lid = p.defaultListId ?? p.scopeLists[0]?.id
  return (
    <div className="w-72 shrink-0 snap-start flex flex-col max-h-full">
      <div className="flex items-center gap-2 px-1 pb-2">
        <span className="size-2.5 rounded-full" style={{ background: g.color ?? g.status?.color ?? '#9ca3af' }} />
        <span className="font-medium text-sm uppercase tracking-wide truncate">{g.status?.name ?? g.label}</span><span className="text-xs text-muted">{g.tasks.length}</span>
      </div>
      <div ref={setNodeRef} className={cn('flex-1 overflow-y-auto rounded-xl bg-surface2/60 p-2 space-y-2 min-h-24 transition', isOver && 'bg-brand-soft')}>
        {g.tasks.map((t) => <DCard key={t.id} t={t} />)}
        {ws.canWrite && lid && <div className="rounded-lg"><QuickAdd listId={lid} statusId={g.status ? statusFor(ws, { list_id: lid } as Task, g.status) ?? undefined : undefined} extra={g.prio !== undefined ? { priority: g.prio } : undefined} placeholder="Nova tarefa" /></div>}
      </div>
    </div>
  )
}

const collision: CollisionDetection = (args) => { const pw = pointerWithin(args); return pw.length ? pw : rectIntersection(args) }

export default function BoardView(p: ViewProps) {
  const ws = useWs()
  const groups = useGrouped(p.tasks, p.filters.group, p.filters.sort, p.groups, true)
  const [active, setActive] = useState<Task | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }))
  const onEnd = async (e: DragEndEvent) => {
    setActive(null)
    const t = ws.taskById.get(String(e.active.id)); const over = e.over?.id ? String(e.over.id) : null
    if (!t || !over || !ws.canWrite) return
    let target: Group | undefined; let pos: number | undefined
    if (over.startsWith('col:')) {
      target = groups.find((g) => 'col:' + g.key === over)
      if (target) pos = between(target.tasks.filter((x) => x.id !== t.id).at(-1)?.position, undefined)
    } else if (over.startsWith('card:')) {
      const oid = over.slice(5); if (oid === t.id) return
      target = groups.find((g) => g.tasks.some((x) => x.id === oid))
      if (target) { const arr = target.tasks.filter((x) => x.id !== t.id); const i = arr.findIndex((x) => x.id === oid); pos = between(arr[i - 1]?.position, arr[i]?.position) }
    }
    if (target) await applyGroupDrop(ws, t, target, { position: pos } as any)
  }
  return (
    <DndContext sensors={sensors} collisionDetection={collision} onDragStart={(e: DragStartEvent) => setActive(ws.taskById.get(String(e.active.id)) ?? null)} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <div className="h-full overflow-x-auto snap-x p-4 flex gap-3 items-start">
        {groups.filter((g) => g.tasks.length || p.filters.group === 'status' || p.filters.group === 'priority').map((g) => <Column key={g.key} g={g} p={p} />)}
      </div>
      <DragOverlay>{active ? <div className="w-72"><Card t={active} overlay /></div> : null}</DragOverlay>
    </DndContext>
  )
}
