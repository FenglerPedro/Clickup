import { useMemo, useState } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import { List as ListI, KanbanSquare, Table2, Calendar as CalI, GanttChart, Users, Search, SlidersHorizontal, Plus, Download, Layers } from 'lucide-react'
import { useWs } from '../lib/data'
import { useUi } from '../lib/ui'
import { Button, Empty, IconBtn, Menu, useLocal } from '../components/ui'
import { cn, csvCell, downloadFile, fmtMinutes, prio, PRIORITIES } from '../lib/utils'
import { DEFAULT_FILTERS, sKey, type Filters, type StatusGroup, type ViewProps } from '../views/common'
import ListView from '../views/ListView'
import BoardView from '../views/BoardView'
import TableView from '../views/TableView'
import CalendarView from '../views/CalendarView'
import GanttView from '../views/GanttView'
import WorkloadView from '../views/WorkloadView'

const VIEWS = [
  { id: 'list', label: 'Lista', icon: ListI }, { id: 'board', label: 'Quadro', icon: KanbanSquare }, { id: 'table', label: 'Tabela', icon: Table2 },
  { id: 'calendar', label: 'Calendário', icon: CalI }, { id: 'gantt', label: 'Gantt', icon: GanttChart }, { id: 'workload', label: 'Carga', icon: Users },
] as const

export default function TaskScope({ scope }: { scope: 'all' | 'space' | 'folder' | 'list' }) {
  const { id } = useParams(); const ws = useWs(); const ui = useUi(); const [sp, setSp] = useSearchParams()
  const key = `${scope}-${id ?? ''}`
  const [saved, setSaved] = useLocal<string>('fup-view-' + key, 'list')
  const view = (sp.get('v') ?? saved) as (typeof VIEWS)[number]['id']
  const [f, setF] = useLocal<Filters>('fup-filters-' + key, DEFAULT_FILTERS)
  const filters = { ...DEFAULT_FILTERS, ...f }
  const [showFilters, setShowFilters] = useState(false)

  const info = useMemo(() => {
    const l = scope === 'list' ? ws.listById.get(id!) : undefined
    const fo = scope === 'folder' ? ws.folderById.get(id!) : undefined
    const sp_ = scope === 'space' ? ws.spaceById.get(id!) : undefined
    let lists = ws.lists.filter((x) => !x.archived)
    if (scope === 'list') lists = l ? [l] : []
    if (scope === 'folder') lists = lists.filter((x) => x.folder_id === id)
    if (scope === 'space') lists = lists.filter((x) => x.space_id === id)
    const title = scope === 'all' ? 'Todas as tarefas' : l?.name ?? fo?.name ?? sp_?.name ?? ''
    const spaceOf = l ? ws.spaceById.get(l.space_id) : fo ? ws.spaceById.get(fo.space_id) : sp_
    return { lists, title, spaceOf, valid: scope === 'all' || !!(l || fo || sp_), listEntity: l }
  }, [scope, id, ws.lists, ws.listById, ws.folderById, ws.spaceById])

  const listIds = useMemo(() => new Set(info.lists.map((l) => l.id)), [info.lists])
  const allInScope = useMemo(() => ws.tasks.filter((t) => listIds.has(t.list_id) && !t.archived), [ws.tasks, listIds])

  const groups: StatusGroup[] = useMemo(() => {
    const m = new Map<string, StatusGroup>()
    const spaces = [...new Set(info.lists.map((l) => l.space_id))]
    for (const sid of spaces) for (const s of ws.statusesOfSpace.get(sid) ?? []) { const k = sKey(s.name); if (!m.has(k)) m.set(k, { key: k, name: s.name, color: s.color, type: s.type }) }
    return [...m.values()]
  }, [info.lists, ws.statusesOfSpace])

  const tasks = useMemo(() => {
    const q = filters.q.trim().toLowerCase()
    return allInScope.filter((t) => {
      if (!filters.showSubs && t.parent_id) return false
      if (!filters.showDone && ws.isDone(t)) return false
      if (q && !t.title.toLowerCase().includes(q)) return false
      const a = ws.assigneesOf.get(t.id) ?? []
      if (filters.assignee === 'me' && !a.includes(ws.me.id)) return false
      if (filters.assignee === 'none' && a.length) return false
      if (filters.assignee && !['me', 'none'].includes(filters.assignee) && !a.includes(filters.assignee)) return false
      if (filters.prio >= 0 && t.priority !== filters.prio) return false
      if (filters.status) { const s = ws.statusById.get(t.status_id ?? ''); if (!s || sKey(s.name) !== filters.status) return false }
      if (filters.tag && !(ws.tagsOf.get(t.id) ?? []).includes(filters.tag)) return false
      return true
    })
  }, [allInScope, filters, ws.assigneesOf, ws.tagsOf, ws.statusById, ws.tasks])

  if (ws.loading) return null
  if (!info.valid) return <Empty title="Não encontrado">Esse item foi removido ou você não tem acesso.</Empty>

  const defaultListId = scope === 'list' ? id : info.lists.length === 1 ? info.lists[0].id : undefined
  const props: ViewProps = { tasks, allInScope, filters, setFilters: setF, defaultListId, scopeLists: info.lists, groups }
  const setView = (v: string) => { setSaved(v); setSp((p) => { const n = new URLSearchParams(p); n.delete('v'); return n }, { replace: true }) }
  const activeCount = [filters.q, filters.assignee, filters.prio >= 0, filters.status, filters.tag, !filters.showDone, filters.showSubs].filter(Boolean).length
  const set = (patch: Partial<Filters>) => setF({ ...filters, ...patch })

  const exportCsv = () => {
    const rows = [['#', 'Título', 'Lista', 'Status', 'Prioridade', 'Responsáveis', 'Início', 'Prazo', 'Estimativa', 'Tags', 'Concluída em']]
    for (const t of allInScope) rows.push([String(t.num), t.title, ws.listById.get(t.list_id)?.name ?? '', ws.statusById.get(t.status_id ?? '')?.name ?? '', prio(t.priority).label,
      (ws.assigneesOf.get(t.id) ?? []).map((i) => ws.profiles.get(i)?.name).join(', '), t.start_date ?? '', t.due_date ?? '', fmtMinutes(t.time_estimate), (ws.tagsOf.get(t.id) ?? []).map((i) => ws.tagById.get(i)?.name).join(', '), t.completed_at?.slice(0, 10) ?? ''])
    downloadFile(`${info.title}.csv`, '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\n'), 'text/csv')
  }

  const View = { list: ListView, board: BoardView, table: TableView, calendar: CalendarView, gantt: GanttView, workload: WorkloadView }[view] ?? ListView
  const noScroll = view === 'board' || view === 'gantt'

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 pt-3 border-b border-line bg-surface">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <div className="text-xs text-muted truncate">{info.spaceOf?.name}{scope === 'list' && info.listEntity?.folder_id ? ' / ' + ws.folderById.get(info.listEntity.folder_id)?.name : ''}</div>
            <h1 className="text-xl font-bold truncate">{info.title}</h1>
          </div>
          <Menu trigger={<IconBtn title="Mais"><Download size={17} /></IconBtn>} items={[{ label: 'Exportar CSV', icon: <Download size={14} />, onClick: exportCsv }]} />
          {ws.canWrite && <Button onClick={() => ui.newTask({ listId: defaultListId })}><Plus size={15} /><span className="hidden sm:inline">Tarefa</span></Button>}
        </div>
        <div className="flex items-center gap-1 mt-2 overflow-x-auto -mx-1 px-1">
          {VIEWS.map((v) => (
            <button key={v.id} onClick={() => setView(v.id)} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm border-b-2 whitespace-nowrap', view === v.id ? 'border-brand text-brand font-medium' : 'border-transparent text-muted hover:text-fg')}><v.icon size={15} />{v.label}</button>
          ))}
          <span className="flex-1" />
          <button onClick={() => setShowFilters(!showFilters)} className={cn('flex items-center gap-1.5 px-3 py-1.5 mb-1 rounded-lg text-sm', showFilters || activeCount ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-hover')}>
            <SlidersHorizontal size={15} />Filtros{activeCount > 0 && <span className="rounded-full bg-brand text-brand-fg text-[10px] px-1.5">{activeCount}</span>}</button>
        </div>
      </div>
      {(showFilters || activeCount > 0) && (
        <div className="px-4 py-2 border-b border-line bg-surface flex flex-wrap items-center gap-2 text-sm">
          <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" /><input value={filters.q} onChange={(e) => set({ q: e.target.value })} placeholder="Buscar…" className="w-40 rounded-lg border border-line bg-surface2 pl-8 pr-2 py-1.5 outline-none focus:border-brand" /></div>
          <Sel value={filters.assignee} onChange={(v) => set({ assignee: v })}><option value="">Responsável</option><option value="me">Eu</option><option value="none">Sem responsável</option>{ws.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Sel>
          <Sel value={String(filters.prio)} onChange={(v) => set({ prio: +v })}><option value="-1">Prioridade</option>{PRIORITIES.slice(1).reverse().map((p) => <option key={p.v} value={p.v}>{p.label}</option>)}<option value="0">Sem prioridade</option></Sel>
          <Sel value={filters.status} onChange={(v) => set({ status: v })}><option value="">Status</option>{groups.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}</Sel>
          {ws.tags.length > 0 && <Sel value={filters.tag} onChange={(v) => set({ tag: v })}><option value="">Tag</option>{ws.tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Sel>}
          <label className="flex items-center gap-1.5 text-muted"><input type="checkbox" className="accent-[var(--brand)]" checked={filters.showDone} onChange={(e) => set({ showDone: e.target.checked })} />Concluídas</label>
          <label className="flex items-center gap-1.5 text-muted"><input type="checkbox" className="accent-[var(--brand)]" checked={filters.showSubs} onChange={(e) => set({ showSubs: e.target.checked })} />Subtarefas</label>
          {['list', 'board'].includes(view) && <Sel value={filters.group} onChange={(v) => set({ group: v })} icon={<Layers size={13} />}><option value="status">Agrupar: Status</option><option value="priority">Agrupar: Prioridade</option><option value="assignee">Agrupar: Responsável</option>{view === 'list' && <><option value="due">Agrupar: Prazo</option><option value="list">Agrupar: Lista</option><option value="none">Sem agrupamento</option></>}</Sel>}
          {['list', 'board', 'table'].includes(view) && <Sel value={filters.sort} onChange={(v) => set({ sort: v })}><option value="manual">Ordem manual</option><option value="due">Por prazo</option><option value="prio">Por prioridade</option><option value="created">Mais recentes</option><option value="title">A–Z</option></Sel>}
          {activeCount > 0 && <button className="text-xs text-brand" onClick={() => setF(DEFAULT_FILTERS)}>Limpar</button>}
        </div>
      )}
      <div className={cn('flex-1 min-h-0', noScroll ? 'overflow-hidden' : 'overflow-auto')}>
        {!info.lists.length ? <Empty title="Nenhuma lista aqui">Crie uma lista pela barra lateral (menu ⋯ do espaço).</Empty> : <View {...props} />}
      </div>
    </div>
  )
}

function Sel({ value, onChange, children, icon }: { value: string; onChange: (v: string) => void; children: React.ReactNode; icon?: React.ReactNode }) {
  return <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-lg border border-line bg-surface2 px-2 py-1.5 outline-none focus:border-brand max-w-44">{children}</select>
}
