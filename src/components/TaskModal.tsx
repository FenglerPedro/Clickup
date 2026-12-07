import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  X, MoreHorizontal, Play, Square, Plus, Trash2, Copy, Link2, Archive, ArchiveRestore, Paperclip, Check, CircleDot, Users, CalendarDays, Flag, Timer,
  Tag as TagIcon, Repeat, Hash, Clock, ListChecks, GitBranch, FileText, Send, CornerDownRight, FolderInput, Download, Ban,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useWs } from '../lib/data'
import { useUi } from '../lib/ui'
import type { ActivityRow, Attachment, Comment, CustomField, Task } from '../lib/types'
import { askConfirm, askText, Avatar, Button, IconBtn, inputCls, Menu, Modal, Popover, MenuItem, TagChip, toast, useNow, Spinner } from './ui'
import { AssigneePicker, DateField, PriorityPicker, StatusPicker, TagPicker, TaskPicker } from './pickers'
import { Md, MdEditor } from './Markdown'
import { cn, fmtAgo, fmtDate, fmtDateTime, fmtDuration, fmtMinutes, parseEstimate, prio, RECURRENCES, todayStr } from '../lib/utils'

export default function TaskModal({ id, onClose }: { id: string; onClose: () => void }) {
  const ws = useWs()
  const task = ws.taskById.get(id)
  if (!task) {
    return <Modal onClose={onClose} title="Tarefa" size="sm">{ws.loading ? <div className="p-8 flex justify-center"><Spinner /></div> : <p className="p-4 pt-0 text-sm text-muted">Tarefa não encontrada (pode ter sido excluída).</p>}</Modal>
  }
  return (
    <Modal onClose={onClose} size="xl" bare>
      <Inner task={task} onClose={onClose} />
    </Modal>
  )
}

function Prop({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 min-h-9">
      <div className="w-32 shrink-0 flex items-center gap-2 text-sm text-muted">{icon}{label}</div>
      <div className="flex-1 min-w-0 flex items-center gap-2 flex-wrap text-sm">{children}</div>
    </div>
  )
}

function toggleDone(ws: ReturnType<typeof useWs>, t: Task) {
  const sts = ws.statusesForTask(t)
  const target = ws.isDone(t) ? sts.find((s) => s.type === 'open') ?? sts[0] : sts.find((s) => s.type === 'done') ?? sts[sts.length - 1]
  if (target) ws.updateTask(t.id, { status_id: target.id })
}

function Inner({ task, onClose }: { task: Task; onClose: () => void }) {
  const ws = useWs(); const ui = useUi()
  const list = ws.listById.get(task.list_id); const space = list ? ws.spaceById.get(list.space_id) : undefined
  const parent = task.parent_id ? ws.taskById.get(task.parent_id) : undefined
  const [title, setTitle] = useState(task.title)
  const [desc, setDesc] = useState(task.description)
  const [est, setEst] = useState(fmtMinutes(task.time_estimate))
  const focus = useRef({ title: false, desc: false })
  const w = ws.canWrite

  useEffect(() => { if (!focus.current.title) setTitle(task.title) }, [task.title])
  useEffect(() => { if (!focus.current.desc) setDesc(task.description) }, [task.description])
  useEffect(() => setEst(fmtMinutes(task.time_estimate)), [task.time_estimate])

  const now = useNow(1000)
  const runningHere = ws.running?.task_id === task.id
  const tracked = (ws.timeByTask.get(task.id) ?? 0) + (runningHere ? Math.max(0, (now - new Date(ws.running!.started_at).getTime()) / 1000) : 0)
  const subs = (ws.subtasksOf.get(task.id) ?? []).filter((s) => !s.archived).sort((a, b) => a.position - b.position)
  const tagIds = ws.tagsOf.get(task.id) ?? []

  const duplicate = async () => {
    const t = await ws.addTask(task.list_id, task.title + ' (cópia)', { description: task.description, priority: task.priority, due_date: task.due_date, start_date: task.start_date, time_estimate: task.time_estimate, points: task.points, parent_id: task.parent_id, recurrence: task.recurrence })
    if (!t) return
    const a = ws.assigneesOf.get(task.id) ?? []; if (a.length) await ws.setAssignees(t.id, a)
    if (tagIds.length) await ws.setTags(t.id, tagIds)
    toast('Tarefa duplicada', 'ok'); ui.openTask(t.id)
  }
  const move = async (listId: string) => {
    const nl = ws.listById.get(listId)!
    const patch: Partial<Task> = { list_id: listId }
    if (nl.space_id !== list?.space_id) { const sts = ws.statusesOfSpace.get(nl.space_id) ?? []; const cur = task.status_id ? ws.statusById.get(task.status_id) : undefined; patch.status_id = (sts.find((s) => s.type === cur?.type) ?? sts[0])?.id ?? null }
    await ws.updateTask(task.id, patch); ws.invalidate('tasks'); toast('Tarefa movida', 'ok')
  }

  return (
    <div className="flex flex-col min-h-0 flex-1 sm:h-[90vh]">
      {/* cabeçalho */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 text-xs text-muted">
          {space && <span className="size-4 rounded text-[9px] text-white flex items-center justify-center shrink-0" style={{ background: space.color }}>{space.name[0]}</span>}
          <span className="truncate">{space?.name}</span><span>/</span>
          {list && <Link to={`/w/${ws.wsId}/l/${list.id}`} onClick={onClose} className="truncate hover:text-brand">{list.name}</Link>}
          {parent && <><span>/</span><button className="truncate hover:text-brand max-w-40" onClick={() => ui.openTask(parent.id)}>{parent.title}</button></>}
          <span className="shrink-0 ml-1 rounded bg-surface2 px-1.5 py-0.5 font-mono">#{task.num}</span>
          {task.archived && <span className="rounded bg-amber-500/20 text-amber-500 px-1.5 py-0.5">Arquivada</span>}
        </div>
        {w && (runningHere
          ? <Button size="sm" variant="danger" onClick={ws.stopTimer}><Square size={12} fill="currentColor" /> <span className="tabular-nums">{fmtDuration(tracked)}</span></Button>
          : <Button size="sm" variant="soft" onClick={() => ws.startTimer(task.id)}><Play size={12} fill="currentColor" /> Iniciar</Button>)}
        <Menu trigger={<IconBtn title="Mais"><MoreHorizontal size={18} /></IconBtn>} width={220} items={[
          { label: 'Copiar link', icon: <Link2 size={14} />, onClick: () => { navigator.clipboard?.writeText(`${location.origin}/w/${ws.wsId}/home?task=${task.id}`); toast('Link copiado', 'ok') } },
          ...(w ? [
            { label: 'Duplicar', icon: <Copy size={14} />, onClick: duplicate },
            { label: task.archived ? 'Restaurar' : 'Arquivar', icon: task.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />, onClick: () => ws.updateTask(task.id, { archived: !task.archived }) },
            'sep' as const,
            { label: 'Excluir', icon: <Trash2 size={14} />, danger: true, onClick: async () => { if (await askConfirm(`Excluir "${task.title}"${subs.length ? ' e suas subtarefas' : ''}?`)) { await ws.deleteTask(task.id); onClose() } } },
          ] : []),
        ]} />
        <IconBtn onClick={onClose} title="Fechar"><X size={18} /></IconBtn>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* coluna principal */}
        <div className="lg:overflow-y-auto p-4 sm:p-6 space-y-6">
          <textarea value={title} rows={1} disabled={!w} onChange={(e) => { setTitle(e.target.value); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 'px' }}
            ref={(el) => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px' } }}
            onFocus={() => (focus.current.title = true)}
            onBlur={() => { focus.current.title = false; const v = title.trim(); if (v && v !== task.title) ws.updateTask(task.id, { title: v }); else setTitle(task.title) }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLElement).blur() } }}
            className={cn('w-full resize-none bg-transparent text-2xl font-bold outline-none leading-snug', ws.isDone(task) && 'line-through text-muted')} />

          <div className="space-y-0.5">
            <Prop icon={<CircleDot size={15} />} label="Status"><StatusPicker task={task} /></Prop>
            <Prop icon={<Users size={15} />} label="Responsáveis"><AssigneePicker task={task} size={26} max={6} />
              {(ws.assigneesOf.get(task.id) ?? []).length > 0 && <span className="text-xs text-muted">{(ws.assigneesOf.get(task.id) ?? []).map((i) => ws.profiles.get(i)?.name.split(' ')[0]).join(', ')}</span>}</Prop>
            <Prop icon={<CalendarDays size={15} />} label="Datas">
              <DateField value={task.start_date} placeholder="Início" disabled={!w} onChange={(v) => ws.updateTask(task.id, { start_date: v })} />
              <span className="text-muted">→</span>
              <DateField value={task.due_date} placeholder="Prazo" disabled={!w} overdue={!!task.due_date && !ws.isDone(task) && task.due_date < todayStr()} onChange={(v) => ws.updateTask(task.id, { due_date: v })} />
            </Prop>
            <Prop icon={<Flag size={15} />} label="Prioridade"><PriorityPicker task={task} label /></Prop>
            <Prop icon={<FolderInput size={15} />} label="Lista">
              <select disabled={!w} value={task.list_id} onChange={(e) => move(e.target.value)} className="rounded-md bg-transparent border border-transparent hover:border-line px-1 py-1 text-sm outline-none max-w-full">
                {ws.spaces.map((s) => <optgroup key={s.id} label={s.name}>{ws.lists.filter((l) => l.space_id === s.id).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>)}
              </select>
            </Prop>
            <Prop icon={<Clock size={15} />} label="Estimativa">
              <input value={est} disabled={!w} onChange={(e) => setEst(e.target.value)} placeholder="ex.: 2h 30m" className="w-28 rounded-md bg-transparent border border-transparent hover:border-line focus:border-brand px-2 py-1 text-sm outline-none"
                onBlur={() => { const m = parseEstimate(est); if (est.trim() && m === null) { toast('Formato inválido. Use 1h 30m, 45m ou 90', 'error'); setEst(fmtMinutes(task.time_estimate)) } else if (m !== task.time_estimate) ws.updateTask(task.id, { time_estimate: m }) }} />
            </Prop>
            <Prop icon={<Timer size={15} />} label="Tempo gasto"><span className="tabular-nums">{fmtDuration(tracked, true) || '0m'}</span>
              {task.time_estimate ? <span className="text-xs text-muted">de {fmtMinutes(task.time_estimate)} ({Math.round((tracked / 60 / task.time_estimate) * 100)}%)</span> : null}</Prop>
            <Prop icon={<TagIcon size={15} />} label="Tags">
              {tagIds.map((i) => ws.tagById.get(i)).filter(Boolean).map((t) => <TagChip key={t!.id} t={t!} />)}
              <TagPicker task={task}><span className="inline-flex items-center gap-1 rounded border border-dashed border-line px-1.5 py-0.5 text-xs text-muted hover:text-fg"><Plus size={11} />Tag</span></TagPicker>
            </Prop>
            <Prop icon={<Repeat size={15} />} label="Repetir">
              <select disabled={!w} value={task.recurrence ?? ''} onChange={(e) => ws.updateTask(task.id, { recurrence: e.target.value || null })} className="rounded-md bg-transparent border border-transparent hover:border-line px-1 py-1 text-sm outline-none">
                {RECURRENCES.map((r) => <option key={r.v} value={r.v}>{r.label}</option>)}</select>
            </Prop>
            <Prop icon={<Hash size={15} />} label="Pontos">
              <input type="number" disabled={!w} defaultValue={task.points ?? ''} key={task.points ?? 'n'} placeholder="—" className="w-20 rounded-md bg-transparent border border-transparent hover:border-line focus:border-brand px-2 py-1 text-sm outline-none"
                onBlur={(e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v !== task.points) ws.updateTask(task.id, { points: v }) }} />
            </Prop>
            {ws.fields.map((f) => <FieldRow key={f.id} f={f} task={task} />)}
          </div>

          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold mb-2"><FileText size={15} /> Descrição</h3>
            <div onFocus={() => (focus.current.desc = true)}>
              <MdEditor value={desc} onChange={setDesc} readOnly={!w} placeholder="Escreva detalhes, links, critérios de aceite… (aceita Markdown)"
                onBlur={() => { focus.current.desc = false; if (desc !== task.description) ws.updateTask(task.id, { description: desc }) }} />
            </div>
          </section>

          <Subtasks task={task} subs={subs} />
          <Checklists task={task} />
          <Dependencies task={task} />
          <Attachments task={task} />
          <TimeSection task={task} />
        </div>

        {/* atividade */}
        <Feed task={task} />
      </div>
    </div>
  )
}

/* ---------- campo personalizado ---------- */
export function FieldInput({ f, task, compact }: { f: CustomField; task: Task; compact?: boolean }) {
  const ws = useWs(); const v = ws.valuesOf.get(task.id)?.get(f.id)
  const set = (x: any) => ws.setFieldValue(task.id, f.id, x)
  const cls = cn('rounded-md bg-transparent border border-transparent hover:border-line focus:border-brand px-2 py-1 text-sm outline-none', compact ? 'w-full' : 'min-w-40')
  switch (f.type) {
    case 'checkbox': return <input type="checkbox" disabled={!ws.canWrite} checked={!!v} onChange={(e) => set(e.target.checked)} className="size-4 accent-[var(--brand)]" />
    case 'date': return <DateField value={v ?? null} disabled={!ws.canWrite} onChange={set} />
    case 'select': return <select disabled={!ws.canWrite} value={v ?? ''} onChange={(e) => set(e.target.value || null)} className={cls}><option value="">—</option>{f.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
    case 'number': case 'money': return <input type="number" step="any" disabled={!ws.canWrite} defaultValue={v ?? ''} key={String(v)} placeholder={f.type === 'money' ? 'R$ 0,00' : '—'} className={cls} onBlur={(e) => { const n = e.target.value === '' ? null : Number(e.target.value); if (n !== (v ?? null)) set(n) }} />
    default: return <input type={f.type === 'url' ? 'url' : f.type === 'email' ? 'email' : 'text'} disabled={!ws.canWrite} defaultValue={v ?? ''} key={String(v)} placeholder="—" className={cls} onBlur={(e) => { if (e.target.value !== (v ?? '')) set(e.target.value || null) }} />
  }
}
function FieldRow({ f, task }: { f: CustomField; task: Task }) {
  return <Prop icon={<span className="size-3.5 rounded-sm border border-muted/60 inline-block" />} label={f.name}><FieldInput f={f} task={task} /></Prop>
}

/* ---------- subtarefas ---------- */
function Subtasks({ task, subs }: { task: Task; subs: Task[] }) {
  const ws = useWs(); const ui = useUi(); const [t, setT] = useState('')
  const done = subs.filter((s) => ws.isDone(s)).length
  const add = async () => { const v = t.trim(); if (!v) return; setT(''); await ws.addTask(task.list_id, v, { parent_id: task.id }) }
  return (
    <section>
      <h3 className="flex items-center gap-2 text-sm font-semibold mb-2"><GitBranch size={15} /> Subtarefas {subs.length > 0 && <span className="text-xs text-muted font-normal">{done}/{subs.length}</span>}</h3>
      {subs.length > 0 && <div className="h-1.5 rounded-full bg-surface2 mb-2 overflow-hidden"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${(done / subs.length) * 100}%` }} /></div>}
      <div className="rounded-xl border border-line divide-y divide-line">
        {subs.map((s) => (
          <div key={s.id} className="flex items-center gap-2 px-3 py-2 hover:bg-hover/60">
            <button disabled={!ws.canWrite} onClick={() => toggleDone(ws, s)} className={cn('size-4 rounded-full border-2 flex items-center justify-center shrink-0', ws.isDone(s) ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-muted')}>{ws.isDone(s) && <Check size={10} strokeWidth={4} />}</button>
            <button onClick={() => ui.openTask(s.id)} className={cn('flex-1 text-left text-sm truncate', ws.isDone(s) && 'line-through text-muted')}>{s.title}</button>
            <AssigneePicker task={s} size={20} showEmpty={false} />
            {s.due_date && <span className="text-xs text-muted">{fmtDate(s.due_date)}</span>}
          </div>))}
        {ws.canWrite && <div className="flex items-center gap-2 px-3 py-2"><Plus size={14} className="text-muted" /><input value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Adicionar subtarefa…" className="flex-1 bg-transparent text-sm outline-none" /></div>}
      </div>
    </section>
  )
}

/* ---------- checklists ---------- */
function Checklists({ task }: { task: Task }) {
  const ws = useWs()
  const cls = ws.checklists.filter((c) => c.task_id === task.id).sort((a, b) => a.position - b.position)
  return (
    <section>
      <div className="flex items-center justify-between mb-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><ListChecks size={15} /> Checklists</h3>
        {ws.canWrite && <Button size="sm" variant="ghost" onClick={async () => { const n = await askText({ title: 'Nova checklist', value: 'Checklist' }); if (n) ws.db.insert('checklists', { task_id: task.id, title: n, position: Date.now() / 1000 }) }}><Plus size={12} />Checklist</Button>}
      </div>
      <div className="space-y-3">{cls.map((c) => <ChecklistBlock key={c.id} id={c.id} />)}</div>
    </section>
  )
}
function ChecklistBlock({ id }: { id: string }) {
  const ws = useWs(); const [t, setT] = useState('')
  const c = ws.checklists.find((x) => x.id === id)!
  const items = ws.checklistItems.filter((i) => i.checklist_id === id).sort((a, b) => a.position - b.position)
  const done = items.filter((i) => i.done).length
  const add = async () => { const v = t.trim(); if (!v) return; setT(''); await ws.db.insert('checklist_items', { checklist_id: id, text: v, position: Date.now() / 1000 }) }
  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex items-center gap-2 mb-2">
        <span className="font-medium text-sm flex-1 truncate">{c.title}</span><span className="text-xs text-muted">{done}/{items.length}</span>
        {ws.canWrite && <IconBtn title="Excluir checklist" onClick={async () => { if (await askConfirm('Excluir checklist?')) ws.db.remove('checklists', { id }) }}><Trash2 size={13} /></IconBtn>}
      </div>
      {items.length > 0 && <div className="h-1 rounded-full bg-surface2 mb-2 overflow-hidden"><div className="h-full bg-brand" style={{ width: `${(done / items.length) * 100}%` }} /></div>}
      {items.map((i) => (
        <div key={i.id} className="group flex items-center gap-2 py-1">
          <input type="checkbox" disabled={!ws.canWrite} checked={i.done} onChange={(e) => ws.db.update('checklist_items', { id: i.id }, { done: e.target.checked })} className="size-4 accent-[var(--brand)]" />
          <span className={cn('flex-1 text-sm', i.done && 'line-through text-muted')}>{i.text}</span>
          {ws.canWrite && <button className="opacity-0 group-hover:opacity-100 max-lg:opacity-60 text-muted" onClick={() => ws.db.remove('checklist_items', { id: i.id })}><X size={14} /></button>}
        </div>))}
      {ws.canWrite && <input value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Novo item (Enter)…" className="mt-1 w-full bg-transparent text-sm outline-none border-t border-line pt-2" />}
    </div>
  )
}

/* ---------- dependências ---------- */
function Dependencies({ task }: { task: Task }) {
  const ws = useWs(); const ui = useUi()
  const by = ws.blockedBy.get(task.id) ?? []; const bl = ws.blocking.get(task.id) ?? []
  if (!by.length && !bl.length && !ws.canWrite) return null
  const row = (id: string, rm?: () => void) => { const t = ws.taskById.get(id); if (!t) return null
    return <div key={id} className="flex items-center gap-2 px-3 py-2 text-sm"><button className={cn('flex-1 text-left truncate hover:text-brand', ws.isDone(t) && 'line-through text-muted')} onClick={() => ui.openTask(id)}>{t.title}</button>{rm && ws.canWrite && <button onClick={rm} className="text-muted"><X size={14} /></button>}</div> }
  return (
    <section>
      <div className="flex items-center justify-between mb-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Ban size={15} /> Dependências</h3>
        {ws.canWrite && <TaskPicker exclude={[task.id, ...by, ...bl]} onPick={(id) => ws.db.insert('task_dependencies', { task_id: task.id, depends_on_id: id })}><Button size="sm" variant="ghost"><Plus size={12} />Bloqueada por</Button></TaskPicker>}
      </div>
      {(by.length > 0 || bl.length > 0) && <div className="rounded-xl border border-line divide-y divide-line">
        {by.length > 0 && <div className="px-3 py-1.5 text-[11px] uppercase text-muted bg-surface2/50">Esperando por</div>}
        {by.map((id) => row(id, () => ws.db.remove('task_dependencies', { task_id: task.id, depends_on_id: id })))}
        {bl.length > 0 && <div className="px-3 py-1.5 text-[11px] uppercase text-muted bg-surface2/50">Bloqueando</div>}
        {bl.map((id) => row(id))}
      </div>}
    </section>
  )
}

/* ---------- anexos ---------- */
function Attachments({ task }: { task: Task }) {
  const ws = useWs(); const inp = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false)
  const q = useQuery({ queryKey: ['t', ws.wsId, 'task_attachments', task.id], queryFn: async () => (await supabase.from('task_attachments').select('*').eq('task_id', task.id).order('created_at')).data as Attachment[] })
  const files = q.data ?? []
  const upload = async (fl: FileList | null) => {
    if (!fl?.length) return; setBusy(true)
    for (const f of Array.from(fl)) { if (f.size > 50 * 1024 * 1024) { toast(`${f.name} passa de 50 MB`, 'error'); continue } await ws.uploadAttachment(task.id, f) }
    setBusy(false); if (inp.current) inp.current.value = ''
  }
  return (
    <section>
      <div className="flex items-center justify-between mb-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Paperclip size={15} /> Anexos {files.length > 0 && <span className="text-xs text-muted font-normal">{files.length}</span>}</h3>
        {ws.canWrite && <><input ref={inp} type="file" multiple hidden onChange={(e) => upload(e.target.files)} /><Button size="sm" variant="ghost" loading={busy} onClick={() => inp.current?.click()}><Plus size={12} />Anexar</Button></>}
      </div>
      <div className="grid sm:grid-cols-2 gap-2">{files.map((f) => <AttachmentItem key={f.id} f={f} />)}</div>
    </section>
  )
}
function AttachmentItem({ f }: { f: Attachment }) {
  const ws = useWs()
  const url = useQuery({ queryKey: ['signed', f.path], staleTime: 50 * 60_000, queryFn: async () => (await supabase.storage.from('attachments').createSignedUrl(f.path, 3600)).data?.signedUrl ?? null })
  const img = f.mime?.startsWith('image/')
  return (
    <div className="group flex items-center gap-3 rounded-xl border border-line p-2">
      <a href={url.data ?? '#'} target="_blank" rel="noreferrer" className="size-12 shrink-0 rounded-lg bg-surface2 overflow-hidden flex items-center justify-center text-muted">
        {img && url.data ? <img src={url.data} className="size-full object-cover" /> : <FileText size={20} />}
      </a>
      <div className="flex-1 min-w-0"><a href={url.data ?? '#'} target="_blank" rel="noreferrer" className="block text-sm truncate hover:text-brand">{f.name}</a><div className="text-[11px] text-muted">{f.size ? (f.size / 1024 > 1024 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.round(f.size / 1024) + ' KB') : ''} · {fmtAgo(f.created_at)}</div></div>
      <a href={url.data ?? '#'} download={f.name} className="text-muted hover:text-fg p-1"><Download size={14} /></a>
      {ws.canWrite && <IconBtn title="Remover" onClick={async () => { if (await askConfirm(`Remover ${f.name}?`)) { await supabase.storage.from('attachments').remove([f.path]); await ws.db.remove('task_attachments', { id: f.id }) } }}><Trash2 size={13} /></IconBtn>}
    </div>
  )
}

/* ---------- tempo ---------- */
function TimeSection({ task }: { task: Task }) {
  const ws = useWs(); const [open, setOpen] = useState(false)
  const [dur, setDur] = useState(''); const [date, setDate] = useState(todayStr()); const [note, setNote] = useState('')
  const entries = ws.timeEntries.filter((e) => e.task_id === task.id && e.ended_at).sort((a, b) => b.started_at.localeCompare(a.started_at))
  const add = async () => {
    const m = parseEstimate(dur); if (!m) return toast('Informe a duração: 1h 30m, 45m ou 90', 'error')
    const start = new Date(date + 'T09:00:00')
    await ws.db.insert('time_entries', { task_id: task.id, started_at: start.toISOString(), ended_at: new Date(start.getTime() + m * 60000).toISOString(), seconds: m * 60, note })
    setDur(''); setNote(''); setOpen(false)
  }
  if (!entries.length && !ws.canWrite) return null
  return (
    <section>
      <div className="flex items-center justify-between mb-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Timer size={15} /> Registros de tempo</h3>
        {ws.canWrite && <Button size="sm" variant="ghost" onClick={() => setOpen(!open)}><Plus size={12} />Lançar manualmente</Button>}
      </div>
      {open && <div className="grid grid-cols-2 sm:grid-cols-[100px_140px_1fr_auto] gap-2 mb-2">
        <input className={inputCls} placeholder="1h 30m" value={dur} onChange={(e) => setDur(e.target.value)} /><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        <input className={cn(inputCls, 'col-span-2 sm:col-span-1')} placeholder="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value)} /><Button onClick={add}>Salvar</Button></div>}
      {entries.length > 0 && <div className="rounded-xl border border-line divide-y divide-line">
        {entries.slice(0, 8).map((e) => (
          <div key={e.id} className="flex items-center gap-2 px-3 py-2 text-sm">
            <Avatar p={ws.profiles.get(e.user_id)} size={20} /><span className="tabular-nums w-16">{fmtDuration(e.seconds, true)}</span>
            <span className="flex-1 truncate text-muted">{e.note || fmtDate(e.started_at.slice(0, 10))}</span><span className="text-xs text-muted">{fmtDate(e.started_at.slice(0, 10))}</span>
            {(e.user_id === ws.me.id || ws.isAdmin) && <button className="text-muted" onClick={() => ws.db.remove('time_entries', { id: e.id })}><X size={14} /></button>}
          </div>))}
      </div>}
    </section>
  )
}

/* ---------- atividade + comentários ---------- */
function actText(a: ActivityRow, ws: ReturnType<typeof useWs>) {
  const d = a.detail ?? {}
  switch (a.action) {
    case 'created': return 'criou esta tarefa'
    case 'status': return <>mudou o status de <b>{d.from ?? '—'}</b> para <b>{d.to ?? '—'}</b></>
    case 'priority': return <>mudou a prioridade de <b>{prio(d.from).label}</b> para <b>{prio(d.to).label}</b></>
    case 'due_date': return d.to ? <>definiu o prazo para <b>{fmtDate(d.to, true)}</b></> : 'removeu o prazo'
    case 'title': return <>renomeou para <b>{d.to}</b></>
    case 'assigned': return <>atribuiu a <b>{ws.profiles.get(d.user_id)?.name ?? 'alguém'}</b></>
    default: return a.action
  }
}

function Feed({ task }: { task: Task }) {
  const ws = useWs(); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const bottom = useRef<HTMLDivElement>(null)
  const act = useQuery({ queryKey: ['t', ws.wsId, 'activity', task.id], queryFn: async () => (await supabase.from('activity').select('*').eq('task_id', task.id).neq('action', 'comment').order('created_at')).data as ActivityRow[] })
  const com = useQuery({ queryKey: ['t', ws.wsId, 'comments', task.id], queryFn: async () => (await supabase.from('comments').select('*').eq('task_id', task.id).order('created_at')).data as Comment[] })
  const feed = useMemo(() => [...(act.data ?? []).map((a) => ({ k: 'a' as const, at: a.created_at, a })), ...(com.data ?? []).map((c) => ({ k: 'c' as const, at: c.created_at, c }))].sort((x, y) => x.at.localeCompare(y.at)), [act.data, com.data])
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }) }, [feed.length])
  const send = async () => {
    const b = text.trim(); if (!b) return; setBusy(true)
    const { error } = await supabase.from('comments').insert({ task_id: task.id, body: b })
    setBusy(false); if (error) return toast(error.message, 'error')
    setText(''); ws.invalidate('comments', 'activity', 'notifications')
  }
  return (
    <div className="lg:border-l border-t lg:border-t-0 border-line flex flex-col lg:h-full min-h-0 bg-surface2/30">
      <div className="px-4 py-3 text-sm font-semibold border-b border-line">Atividade</div>
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 max-lg:max-h-[50vh]">
        {feed.map((it) => it.k === 'a' ? (
          <div key={'a' + it.a.id} className="flex gap-2 text-xs text-muted"><CornerDownRight size={12} className="mt-0.5 shrink-0" /><div><b className="text-fg font-medium">{ws.profiles.get(it.a.user_id ?? '')?.name ?? 'Sistema'}</b> {actText(it.a, ws)} <span className="opacity-70">· {fmtAgo(it.a.created_at)}</span></div></div>
        ) : <CommentItem key={'c' + it.c.id} c={it.c} />)}
        {!feed.length && <p className="text-xs text-muted text-center py-6">Sem atividade ainda.</p>}
        <div ref={bottom} />
      </div>
      <div className="p-3 border-t border-line bg-surface">
        <div className="rounded-xl border border-line focus-within:border-brand bg-surface2/50">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Escreva um comentário… (Ctrl+Enter envia)"
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send() }} className="w-full resize-none bg-transparent p-2.5 text-sm outline-none" />
          <div className="flex justify-end p-1.5"><Button size="sm" onClick={send} loading={busy} disabled={!text.trim()}><Send size={12} />Comentar</Button></div>
        </div>
      </div>
    </div>
  )
}

function CommentItem({ c }: { c: Comment }) {
  const ws = useWs(); const p = ws.profiles.get(c.user_id); const mine = c.user_id === ws.me.id
  const [edit, setEdit] = useState(false); const [v, setV] = useState(c.body)
  return (
    <div className="flex gap-2">
      <Avatar p={p} size={26} />
      <div className="flex-1 min-w-0 rounded-xl bg-surface border border-line px-3 py-2">
        <div className="flex items-center gap-2 text-xs"><b className="font-medium">{p?.name ?? 'Usuário'}</b><span className="text-muted">{fmtAgo(c.created_at)}{c.edited_at ? ' (editado)' : ''}</span>
          <span className="flex-1" />
          {(mine || ws.isAdmin) && <Menu trigger={<MoreHorizontal size={14} className="text-muted" />} width={150} items={[
            ...(mine ? [{ label: 'Editar', onClick: () => setEdit(true) }] : []),
            { label: 'Excluir', danger: true, onClick: async () => { if (await askConfirm('Excluir comentário?')) ws.db.remove('comments', { id: c.id }).then(() => ws.invalidate('comments')) } }]} />}
        </div>
        {edit ? (
          <div className="mt-1 space-y-1"><textarea value={v} onChange={(e) => setV(e.target.value)} className={inputCls} rows={3} />
            <div className="flex gap-1 justify-end"><Button size="sm" variant="ghost" onClick={() => setEdit(false)}>Cancelar</Button><Button size="sm" onClick={async () => { await ws.db.update('comments', { id: c.id }, { body: v, edited_at: new Date().toISOString() }); ws.invalidate('comments'); setEdit(false) }}>Salvar</Button></div></div>
        ) : <Md text={c.body} className="mt-0.5" />}
      </div>
    </div>
  )
}
