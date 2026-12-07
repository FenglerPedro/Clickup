import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Home, Inbox, ListChecks, LayoutDashboard, FileText, Target, Timer, Settings, Search, Plus, ChevronRight, ChevronDown, Folder as FolderI, List as ListI,
  MoreHorizontal, Menu as MenuI, Sun, Moon, LogOut, Bell, Square, Check,
} from 'lucide-react'
import { useWs } from '../lib/data'
import { useAuth } from '../lib/auth'
import { UiCtx, useUi, type NewTaskOpts } from '../lib/ui'
import { useNotifications } from '../lib/hooks'
import { askConfirm, askText, Avatar, Button, IconBtn, Logo, Menu, Modal, Popover, MenuItem, MenuSep, useLocal, useNow, inputCls, PriorityFlag } from './ui'
import { cn, fmtDuration, PALETTE, PRIORITIES, todayStr } from '../lib/utils'
import TaskModal from './TaskModal'
import { useWorkspaces } from '../lib/data'
import type { Space, Folder, List } from '../lib/types'

export default function Layout({ children }: { children: ReactNode }) {
  const ws = useWs()
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const [drawer, setDrawer] = useState(false)
  const [paletteOpen, setPalette] = useState(false)
  const [newTask, setNewTask] = useState<NewTaskOpts | null>(null)
  const loc = useLocation()
  const taskId = sp.get('task')

  useEffect(() => setDrawer(false), [loc.pathname])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(true) } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])

  const api = useMemo(() => ({
    openTask: (id: string | null) => setSp((p) => { const n = new URLSearchParams(p); id ? n.set('task', id) : n.delete('task'); return n }),
    newTask: (o?: NewTaskOpts) => setNewTask(o ?? {}),
    palette: () => setPalette(true),
    toggleTheme: () => { const d = document.documentElement.classList.toggle('dark'); localStorage.setItem('fup-theme', d ? 'dark' : 'light') },
  }), [setSp])

  return (
    <UiCtx.Provider value={api}>
      <div className="h-full flex">
        <aside className="hidden lg:flex w-64 shrink-0 border-r border-line bg-surface flex-col"><Sidebar /></aside>
        {drawer && (
          <div className="lg:hidden fixed inset-0 z-40 flex" onClick={() => setDrawer(false)}>
            <div className="absolute inset-0 bg-black/50" />
            <aside className="relative w-72 max-w-[85vw] bg-surface flex flex-col anim-pop" onClick={(e) => e.stopPropagation()}><Sidebar /></aside>
          </div>
        )}
        <div className="flex-1 min-w-0 flex flex-col">
          <TopBar onMenu={() => setDrawer(true)} />
          <main className="flex-1 min-h-0 overflow-auto">{children}</main>
        </div>
      </div>
      {ws.canWrite && (
        <button onClick={() => setNewTask({})} aria-label="Nova tarefa" className="lg:hidden fixed right-4 bottom-5 z-30 size-14 rounded-full bg-brand text-brand-fg shadow-xl flex items-center justify-center safe-b"><Plus size={26} /></button>
      )}
      {taskId && <TaskModal id={taskId} onClose={() => api.openTask(null)} />}
      {paletteOpen && <Palette onClose={() => setPalette(false)} />}
      {newTask && <NewTaskModal opts={newTask} onClose={() => setNewTask(null)} />}
    </UiCtx.Provider>
  )
}

/* ---------------- Top bar ---------------- */
function TopBar({ onMenu }: { onMenu: () => void }) {
  const ws = useWs()
  const { running, taskById, stopTimer, wsId, canWrite } = ws
  const now = useNow(1000)
  const notifs = useNotifications()
  const unread = notifs.data?.filter((n) => !n.read).length ?? 0
  const t = running ? taskById.get(running.task_id) : undefined
  const nav = useNavigate()
  const ui = useUi()
  return (
    <header className="h-14 shrink-0 flex items-center gap-2 px-3 border-b border-line bg-surface">
      <IconBtn className="lg:hidden" onClick={onMenu} title="Menu"><MenuI size={20} /></IconBtn>
      <div className="lg:hidden flex items-center gap-2"><Logo size={24} /></div>
      <button onClick={ui.palette}
        className="hidden sm:flex items-center gap-2 flex-1 max-w-md rounded-lg border border-line bg-surface2 px-3 py-1.5 text-sm text-muted hover:border-brand">
        <Search size={15} /> Buscar tarefas, listas, docs… <kbd className="ml-auto text-[10px] border border-line rounded px-1">Ctrl K</kbd>
      </button>
      <div className="flex-1 sm:hidden" />
      {running && (
        <div className="flex items-center gap-2 rounded-full bg-brand-soft text-brand pl-3 pr-1 py-1 text-xs font-medium max-w-[55vw]">
          <span className="relative flex size-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-70" /><span className="relative inline-flex rounded-full size-2 bg-red-500" /></span>
          <span className="tabular-nums">{fmtDuration((now - new Date(running.started_at).getTime()) / 1000)}</span>
          <button className="truncate hidden sm:block max-w-40 hover:underline" onClick={() => t && nav(`?task=${t.id}`)}>{t?.title}</button>
          <button onClick={stopTimer} className="rounded-full bg-brand text-brand-fg p-1.5" title="Parar"><Square size={10} fill="currentColor" /></button>
        </div>
      )}
      <IconBtn className="sm:hidden" onClick={ui.palette} title="Buscar"><Search size={19} /></IconBtn>
      <button onClick={() => nav(`/w/${wsId}/inbox`)} className="relative p-2 rounded-md text-muted hover:bg-hover" aria-label="Caixa de entrada">
        <Bell size={19} />{unread > 0 && <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[10px] flex items-center justify-center">{unread > 9 ? '9+' : unread}</span>}
      </button>
    </header>
  )
}

/* ---------------- Sidebar ---------------- */
function Sidebar() {
  const ws = useWs()
  const { user, signOut } = useAuth()
  const nav = useNavigate()
  const workspaces = useWorkspaces()
  const notifs = useNotifications()
  const unread = notifs.data?.filter((n) => !n.read).length ?? 0
  const [open, setOpen] = useLocal<Record<string, boolean>>('fup-tree', {})
  const base = `/w/${ws.wsId}`

  const openCount = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of ws.tasks) if (!t.parent_id && !t.archived && !ws.isDone(t)) m.set(t.list_id, (m.get(t.list_id) ?? 0) + 1)
    return m
  }, [ws.tasks, ws.statusById])

  const link = (to: string, icon: ReactNode, label: string, badge?: number) => (
    <NavLink to={to} end className={({ isActive }) => cn('flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm hover:bg-hover', isActive ? 'bg-brand-soft text-brand font-medium' : 'text-fg')}>
      {icon}<span className="flex-1">{label}</span>{!!badge && <span className="rounded-full bg-red-500 text-white text-[10px] px-1.5 min-w-4 text-center">{badge}</span>}
    </NavLink>
  )

  const spaces = ws.spaces.filter((s) => !s.archived)

  const addSpace = async () => {
    const name = await askText({ title: 'Novo espaço', placeholder: 'Ex.: Marketing, Clientes, Vendas…' })
    if (!name) return
    const [s] = await ws.db.insert('spaces', { workspace_id: ws.wsId, name, color: PALETTE[spaces.length % 8], position: Date.now() / 1000 })
    setOpen({ ...open, [s.id]: true })
    const [l] = await ws.db.insert('lists', { space_id: s.id, name: 'Lista', position: 1 })
    nav(`${base}/l/${l.id}`)
  }

  return (
    <>
      <div className="p-3 border-b border-line">
        <Popover width={256} button={({ toggle }) => (
          <button onClick={toggle} className="w-full flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-hover">
            <Logo size={28} />
            <div className="flex-1 min-w-0 text-left"><div className="font-semibold text-sm truncate">{ws.ws?.name}</div><div className="text-[11px] text-muted -mt-0.5">FenglerUp</div></div>
            <ChevronDown size={14} className="text-muted" />
          </button>)}>
          {(close) => (
            <div className="py-1">
              <div className="px-3 py-1 text-[11px] uppercase text-muted">Workspaces</div>
              {workspaces.data?.map((w) => <MenuItem key={w.id} active={w.id === ws.wsId} onClick={() => { close(); nav(`/w/${w.id}/home`) }}>{w.name}</MenuItem>)}
              <MenuItem icon={<Plus size={14} />} onClick={() => { close(); nav('/new-workspace') }}>Novo workspace</MenuItem>
              <MenuSep />
              <MenuItem icon={<Settings size={14} />} onClick={() => { close(); nav(`${base}/settings`) }}>Configurações</MenuItem>
              <MenuItem icon={<LogOut size={14} />} onClick={signOut}>Sair</MenuItem>
            </div>)}
        </Popover>
      </div>
      <nav className="px-2 py-2 space-y-0.5">
        {link(`${base}/home`, <Home size={17} />, 'Início')}
        {link(`${base}/inbox`, <Inbox size={17} />, 'Caixa de entrada', unread)}
        {link(`${base}/all`, <ListChecks size={17} />, 'Todas as tarefas')}
        {link(`${base}/dashboard`, <LayoutDashboard size={17} />, 'Dashboard')}
        {link(`${base}/docs`, <FileText size={17} />, 'Docs')}
        {link(`${base}/goals`, <Target size={17} />, 'Metas')}
        {link(`${base}/time`, <Timer size={17} />, 'Tempo')}
      </nav>
      <div className="flex items-center justify-between px-4 pt-3 pb-1 text-[11px] uppercase tracking-wide text-muted">
        <span>Espaços</span>{ws.canWrite && <IconBtn onClick={addSpace} title="Novo espaço"><Plus size={14} /></IconBtn>}
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {spaces.map((s) => <SpaceNode key={s.id} s={s} open={!!open[s.id]} toggle={() => setOpen({ ...open, [s.id]: !open[s.id] })} openMap={open} setOpen={setOpen} counts={openCount} />)}
        {!spaces.length && <p className="px-3 text-sm text-muted">Nenhum espaço ainda.</p>}
      </div>
      <div className="border-t border-line p-2 flex items-center gap-2">
        <button onClick={() => nav(`${base}/settings`)} className="flex-1 min-w-0 flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-hover text-left">
          <Avatar p={user} size={28} /><div className="min-w-0"><div className="text-sm truncate">{user?.name}</div><div className="text-[11px] text-muted truncate">{user?.email}</div></div>
        </button>
        <ThemeBtn />
      </div>
    </>
  )
}

function ThemeBtn() {
  const [dark, setDark] = useState(document.documentElement.classList.contains('dark'))
  return <IconBtn title="Tema" onClick={() => { const d = document.documentElement.classList.toggle('dark'); localStorage.setItem('fup-theme', d ? 'dark' : 'light'); setDark(d) }}>{dark ? <Sun size={17} /> : <Moon size={17} />}</IconBtn>
}

function SpaceNode({ s, open, toggle, openMap, setOpen, counts }: { s: Space; open: boolean; toggle: () => void; openMap: Record<string, boolean>; setOpen: (x: Record<string, boolean>) => void; counts: Map<string, number> }) {
  const ws = useWs(); const nav = useNavigate(); const base = `/w/${ws.wsId}`
  const folders = ws.folders.filter((f) => f.space_id === s.id)
  const rootLists = ws.lists.filter((l) => l.space_id === s.id && !l.folder_id && !l.archived)
  const addList = async (folderId: string | null) => {
    const name = await askText({ title: 'Nova lista', placeholder: 'Nome da lista' }); if (!name) return
    const [l] = await ws.db.insert('lists', { space_id: s.id, folder_id: folderId, name, position: Date.now() / 1000 })
    setOpen({ ...openMap, [s.id]: true, ...(folderId ? { [folderId]: true } : {}) }); nav(`${base}/l/${l.id}`)
  }
  const addFolder = async () => {
    const name = await askText({ title: 'Nova pasta', placeholder: 'Nome da pasta' }); if (!name) return
    const [f] = await ws.db.insert('folders', { space_id: s.id, name, position: Date.now() / 1000 })
    setOpen({ ...openMap, [s.id]: true, [f.id]: true })
  }
  return (
    <div>
      <div className="group flex items-center rounded-lg hover:bg-hover">
        <button onClick={toggle} className="p-1 text-muted">{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>
        <NavLink to={`${base}/s/${s.id}`} className={({ isActive }) => cn('flex-1 min-w-0 flex items-center gap-2 py-1.5 text-sm font-medium', isActive && 'text-brand')}>
          <span className="size-5 rounded-md flex items-center justify-center text-[11px] text-white shrink-0" style={{ background: s.color }}>{s.icon ?? s.name[0]?.toUpperCase()}</span>
          <span className="truncate">{s.name}</span>
        </NavLink>
        {ws.canWrite && (
          <span className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex max-lg:opacity-100">
            <Menu trigger={<span className="p-1 text-muted rounded hover:bg-surface2"><MoreHorizontal size={15} /></span>} items={[
              { label: 'Nova lista', icon: <ListI size={14} />, onClick: () => addList(null) },
              { label: 'Nova pasta', icon: <FolderI size={14} />, onClick: addFolder },
              'sep',
              { label: 'Renomear', onClick: async () => { const n = await askText({ title: 'Renomear espaço', value: s.name }); if (n) ws.db.update('spaces', { id: s.id }, { name: n }) } },
              { label: 'Mudar cor', onClick: () => ws.db.update('spaces', { id: s.id }, { color: PALETTE[(PALETTE.indexOf(s.color) + 1) % PALETTE.length] }) },
              { label: 'Excluir espaço', danger: true, onClick: async () => { if (await askConfirm(`Excluir o espaço "${s.name}" e TODAS as suas listas e tarefas? Isso não pode ser desfeito.`)) { await ws.db.remove('spaces', { id: s.id }); ws.invalidate('tasks', 'lists', 'folders', 'statuses'); nav(`${base}/home`) } } },
            ]} />
          </span>
        )}
      </div>
      {open && (
        <div className="ml-3 pl-1 border-l border-line">
          {folders.map((f) => <FolderNode key={f.id} f={f} open={!!openMap[f.id]} toggle={() => setOpen({ ...openMap, [f.id]: !openMap[f.id] })} counts={counts} addList={() => addList(f.id)} />)}
          {rootLists.map((l) => <ListNode key={l.id} l={l} counts={counts} />)}
        </div>
      )}
    </div>
  )
}

function FolderNode({ f, open, toggle, counts, addList }: { f: Folder; open: boolean; toggle: () => void; counts: Map<string, number>; addList: () => void }) {
  const ws = useWs(); const nav = useNavigate(); const base = `/w/${ws.wsId}`
  const lists = ws.lists.filter((l) => l.folder_id === f.id && !l.archived)
  return (
    <div>
      <div className="group flex items-center rounded-lg hover:bg-hover">
        <button onClick={toggle} className="p-1 text-muted">{open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button>
        <NavLink to={`${base}/f/${f.id}`} className={({ isActive }) => cn('flex-1 min-w-0 flex items-center gap-2 py-1.5 text-sm', isActive && 'text-brand font-medium')}><FolderI size={14} className="text-muted shrink-0" /><span className="truncate">{f.name}</span></NavLink>
        {ws.canWrite && <span className="flex lg:opacity-0 group-hover:opacity-100"><Menu trigger={<span className="p-1 text-muted rounded hover:bg-surface2"><MoreHorizontal size={15} /></span>} items={[
          { label: 'Nova lista', icon: <ListI size={14} />, onClick: addList },
          { label: 'Renomear', onClick: async () => { const n = await askText({ title: 'Renomear pasta', value: f.name }); if (n) ws.db.update('folders', { id: f.id }, { name: n }) } },
          { label: 'Excluir pasta', danger: true, onClick: async () => { if (await askConfirm(`Excluir a pasta "${f.name}" e suas listas/tarefas?`)) { await ws.db.remove('folders', { id: f.id }); ws.invalidate('lists', 'tasks'); nav(`${base}/home`) } } },
        ]} /></span>}
      </div>
      {open && <div className="ml-3 pl-1 border-l border-line">{lists.map((l) => <ListNode key={l.id} l={l} counts={counts} />)}{!lists.length && <p className="text-xs text-muted px-2 py-1">Pasta vazia</p>}</div>}
    </div>
  )
}

function ListNode({ l, counts }: { l: List; counts: Map<string, number> }) {
  const ws = useWs(); const nav = useNavigate(); const base = `/w/${ws.wsId}`
  const n = counts.get(l.id)
  return (
    <div className="group flex items-center rounded-lg hover:bg-hover">
      <NavLink to={`${base}/l/${l.id}`} className={({ isActive }) => cn('flex-1 min-w-0 flex items-center gap-2 pl-2 py-1.5 text-sm', isActive ? 'text-brand font-medium' : 'text-fg')}>
        <ListI size={14} className="shrink-0" style={{ color: l.color ?? undefined }} /><span className="truncate flex-1">{l.name}</span>
        {!!n && <span className="text-[11px] text-muted pr-1">{n}</span>}
      </NavLink>
      {ws.canWrite && <span className="flex lg:opacity-0 group-hover:opacity-100"><Menu trigger={<span className="p-1 text-muted rounded hover:bg-surface2"><MoreHorizontal size={15} /></span>} items={[
        { label: 'Renomear', onClick: async () => { const x = await askText({ title: 'Renomear lista', value: l.name }); if (x) ws.db.update('lists', { id: l.id }, { name: x }) } },
        { label: 'Mudar cor', onClick: () => ws.db.update('lists', { id: l.id }, { color: PALETTE[(PALETTE.indexOf(l.color ?? '') + 1) % PALETTE.length] }) },
        { label: 'Excluir lista', danger: true, onClick: async () => { if (await askConfirm(`Excluir a lista "${l.name}" e todas as suas tarefas?`)) { await ws.db.remove('lists', { id: l.id }); ws.invalidate('tasks'); nav(`${base}/home`) } } },
      ]} /></span>}
    </div>
  )
}

/* ---------------- Paleta de comandos ---------------- */
function Palette({ onClose }: { onClose: () => void }) {
  const ws = useWs(); const nav = useNavigate(); const [sp, setSp] = useSearchParams()
  const [q, setQ] = useState(''); const [idx, setIdx] = useState(0)
  const base = `/w/${ws.wsId}`
  const items = useMemo(() => {
    const s = q.trim().toLowerCase()
    const out: { key: string; label: string; sub?: string; icon: ReactNode; run: () => void }[] = []
    const go = (fn: () => void) => () => { onClose(); fn() }
    const open = (id: string) => go(() => setSp((p) => { const n = new URLSearchParams(p); n.set('task', id); return n }))
    ws.tasks.filter((t) => !t.archived && (!s || t.title.toLowerCase().includes(s) || String(t.num) === s.replace('#', ''))).slice(0, s ? 8 : 5)
      .forEach((t) => out.push({ key: 't' + t.id, label: t.title, sub: `#${t.num} · ${ws.listById.get(t.list_id)?.name ?? ''}`, icon: <Check size={15} />, run: open(t.id) }))
    ws.lists.filter((l) => !s || l.name.toLowerCase().includes(s)).slice(0, 5).forEach((l) => out.push({ key: 'l' + l.id, label: l.name, sub: 'Lista · ' + (ws.spaceById.get(l.space_id)?.name ?? ''), icon: <ListI size={15} />, run: go(() => nav(`${base}/l/${l.id}`)) }))
    ws.docs.filter((d) => !s || d.title.toLowerCase().includes(s)).slice(0, 4).forEach((d) => out.push({ key: 'd' + d.id, label: d.title, sub: 'Doc', icon: <FileText size={15} />, run: go(() => nav(`${base}/docs/${d.id}`)) }))
    if (s && ws.canWrite && ws.lists[0]) out.unshift({ key: 'new', label: `Criar tarefa "${q.trim()}"`, sub: 'Na primeira lista', icon: <Plus size={15} />, run: go(async () => { const t = await ws.addTask(ws.lists[0].id, q.trim()); if (t) setSp((p) => { const n = new URLSearchParams(p); n.set('task', t.id); return n }) }) })
    ;[['Início', 'home'], ['Caixa de entrada', 'inbox'], ['Todas as tarefas', 'all'], ['Dashboard', 'dashboard'], ['Docs', 'docs'], ['Metas', 'goals'], ['Tempo', 'time'], ['Configurações', 'settings']]
      .filter(([l]) => s && l.toLowerCase().includes(s)).forEach(([l, p]) => out.push({ key: 'p' + p, label: l, sub: 'Ir para', icon: <ChevronRight size={15} />, run: go(() => nav(`${base}/${p}`)) }))
    return out
  }, [q, ws.tasks, ws.lists, ws.docs])
  useEffect(() => setIdx(0), [q])
  return (
    <Modal onClose={onClose} size="md" bare z={70}>
      <div className="flex items-center gap-2 px-4 border-b border-line"><Search size={17} className="text-muted" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar tarefas, listas, docs… ou digite para criar uma tarefa"
          onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, items.length - 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)) } else if (e.key === 'Enter') items[idx]?.run() }}
          className="flex-1 bg-transparent py-3.5 outline-none text-sm" />
      </div>
      <div className="overflow-y-auto max-h-[60vh] py-1">
        {items.map((it, i) => (
          <button key={it.key} onMouseEnter={() => setIdx(i)} onClick={it.run} className={cn('w-full flex items-center gap-3 px-4 py-2.5 text-left', i === idx && 'bg-hover')}>
            <span className="text-muted">{it.icon}</span><span className="flex-1 truncate text-sm">{it.label}</span><span className="text-xs text-muted truncate max-w-40">{it.sub}</span>
          </button>
        ))}
        {!items.length && <p className="p-6 text-center text-sm text-muted">Nada encontrado.</p>}
      </div>
    </Modal>
  )
}

/* ---------------- Nova tarefa ---------------- */
export function NewTaskModal({ opts, onClose }: { opts: NewTaskOpts; onClose: () => void }) {
  const ws = useWs(); const [, setSp] = useSearchParams()
  const lists = ws.lists.filter((l) => !l.archived)
  const [listId, setListId] = useState(opts.listId ?? localStorage.getItem('fup-lastlist') ?? lists[0]?.id ?? '')
  const [title, setTitle] = useState(opts.title ?? ''); const [due, setDue] = useState(opts.due ?? ''); const [p, setP] = useState(0)
  const [who, setWho] = useState<string[]>([]); const [busy, setBusy] = useState(false)
  const validList = lists.find((l) => l.id === listId)?.id ?? lists[0]?.id
  const create = async (open: boolean) => {
    if (!title.trim() || !validList) return
    setBusy(true)
    const extra: any = { priority: p, due_date: due || null }
    if (opts.statusId) extra.status_id = opts.statusId
    if (opts.parent) extra.parent_id = opts.parent
    const t = await ws.addTask(validList, title.trim(), extra)
    if (t && who.length) await ws.setAssignees(t.id, who)
    setBusy(false)
    if (t) { localStorage.setItem('fup-lastlist', validList); onClose(); if (open) setSp((x) => { const n = new URLSearchParams(x); n.set('task', t.id); return n }) }
  }
  return (
    <Modal onClose={onClose} title="Nova tarefa" size="md" z={60}>
      <form className="p-4 pt-0 space-y-3 overflow-y-auto" onSubmit={(e) => { e.preventDefault(); create(false) }}>
        <input autoFocus className={cn(inputCls, 'text-base')} placeholder="O que precisa ser feito?" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-muted col-span-2">Lista
            <select className={cn(inputCls, 'mt-1')} value={validList} onChange={(e) => setListId(e.target.value)}>
              {ws.spaces.map((s) => <optgroup key={s.id} label={s.name}>{lists.filter((l) => l.space_id === s.id).map((l) => <option key={l.id} value={l.id}>{(l.folder_id ? ws.folderById.get(l.folder_id)?.name + ' / ' : '') + l.name}</option>)}</optgroup>)}
            </select></label>
          <label className="text-xs text-muted">Prazo<input type="date" className={cn(inputCls, 'mt-1')} value={due} onChange={(e) => setDue(e.target.value)} /></label>
          <label className="text-xs text-muted">Prioridade
            <select className={cn(inputCls, 'mt-1')} value={p} onChange={(e) => setP(+e.target.value)}>{PRIORITIES.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}</select></label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ws.people.map((u) => (
            <button type="button" key={u.id} onClick={() => setWho(who.includes(u.id) ? who.filter((x) => x !== u.id) : [...who, u.id])}
              className={cn('flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs', who.includes(u.id) ? 'border-brand bg-brand-soft text-brand' : 'border-line')}><Avatar p={u} size={18} />{u.name.split(' ')[0]}</button>
          ))}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="button" variant="soft" loading={busy} onClick={() => create(true)}>Criar e abrir</Button>
          <Button type="submit" loading={busy}>Criar</Button>
        </div>
      </form>
    </Modal>
  )
}
