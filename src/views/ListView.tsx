import { ChevronDown, ChevronRight } from 'lucide-react'
import { useWs } from '../lib/data'
import { useLocal, Empty } from '../components/ui'
import { QuickAdd, TaskRow, statusFor, useGrouped, type ViewProps } from './common'
import { ListChecks } from 'lucide-react'
import type { Task } from '../lib/types'

export default function ListView(p: ViewProps) {
  const ws = useWs()
  const groups = useGrouped(p.tasks, p.filters.group, p.filters.sort, p.groups)
  const [collapsed, setCollapsed] = useLocal<Record<string, boolean>>('fup-collapsed', {})
  const by = p.filters.group
  if (!p.tasks.length && !p.defaultListId) return <Empty icon={<ListChecks size={36} />} title="Nenhuma tarefa por aqui">Ajuste os filtros ou crie uma tarefa.</Empty>
  return (
    <div className="pb-24">
      <div className="hidden md:flex items-center gap-2.5 px-3 py-1.5 text-[11px] uppercase tracking-wide text-muted border-b border-line sticky top-0 bg-bg z-10" style={{ paddingLeft: 12 + 28 }}>
        <span className="flex-1">Nome</span><span className="hidden lg:block w-14 text-right">Estim.</span>{by !== 'status' && <span className="w-32">Status</span>}<span className="w-28">Prazo</span><span className="w-5">Pri.</span><span className="w-14">Resp.</span><span className="w-4" />
      </div>
      {groups.map((g) => {
        if (!g.tasks.length && by !== 'status') return null
        const closed = !!collapsed[g.key]
        return (
          <section key={g.key} className="mb-2">
            {by !== 'none' && (
              <button onClick={() => setCollapsed({ ...collapsed, [g.key]: !closed })} className="w-full flex items-center gap-2 px-3 py-2 text-left sticky top-0 md:static">
                {closed ? <ChevronRight size={15} className="text-muted" /> : <ChevronDown size={15} className="text-muted" />}{g.label}<span className="text-xs text-muted">{g.tasks.length}</span>
              </button>)}
            {!closed && <>
              {g.tasks.map((t) => <TaskRow key={t.id} t={t} showStatus={by !== 'status'} showList={!p.defaultListId} depth={p.filters.showSubs && t.parent_id ? 1 : 0} />)}
              <QuickAdd listId={p.defaultListId ?? p.scopeLists[0]?.id} statusId={by === 'status' && g.status && (p.defaultListId ?? p.scopeLists[0]?.id) ? statusFor(ws, { list_id: p.defaultListId ?? p.scopeLists[0]?.id } as Task, g.status) ?? undefined : undefined}
                extra={by === 'priority' && g.prio !== undefined ? { priority: g.prio } : undefined} />
            </>}
          </section>)
      })}
    </div>
  )
}
