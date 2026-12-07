import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Download, LogOut, Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useWs } from '../lib/data'
import { useAuth } from '../lib/auth'
import { askConfirm, askText, Avatar, Button, ColorPicker, inputCls, Popover, StatusPill, TagChip, toast, Empty } from '../components/ui'
import { cn, downloadFile, PALETTE, PRIORITIES, ROLE_LABEL } from '../lib/utils'
import type { Automation, CustomField, FieldType, Invite, Role, Status } from '../lib/types'

const TABS = [['perfil', 'Perfil'], ['workspace', 'Workspace'], ['membros', 'Membros'], ['status', 'Status'], ['tags', 'Tags'], ['campos', 'Campos'], ['automacoes', 'Automações']] as const

export default function Settings() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('perfil')
  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 pb-28">
      <h1 className="text-2xl font-bold mb-4">Configurações</h1>
      <div className="flex gap-1 border-b border-line mb-5 overflow-x-auto">{TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={cn('px-3 py-2 text-sm border-b-2 whitespace-nowrap', tab === k ? 'border-brand text-brand font-medium' : 'border-transparent text-muted hover:text-fg')}>{l}</button>)}</div>
      {tab === 'perfil' && <Profile />}{tab === 'workspace' && <WorkspaceTab />}{tab === 'membros' && <Members />}{tab === 'status' && <Statuses />}{tab === 'tags' && <Tags />}{tab === 'campos' && <Fields />}{tab === 'automacoes' && <Automations />}
    </div>
  )
}

const Box = ({ title, children, desc }: { title: string; desc?: string; children: React.ReactNode }) => <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 mb-4 space-y-3"><div><h2 className="font-semibold">{title}</h2>{desc && <p className="text-sm text-muted">{desc}</p>}</div>{children}</section>

function Profile() {
  const { user, refreshProfile, signOut } = useAuth(); const ws = useWs()
  const [name, setName] = useState(user?.name ?? ''); const [color, setColor] = useState(user?.color ?? PALETTE[0])
  const save = async () => { const { error } = await supabase.from('profiles').update({ name: name.trim() || user!.name, color }).eq('id', user!.id); if (error) return toast(error.message, 'error'); await refreshProfile(); ws.invalidate('profiles' as any); toast('Perfil salvo', 'ok') }
  return (
    <Box title="Seu perfil">
      <div className="flex items-center gap-3"><Avatar p={{ name, color }} size={52} /><div className="text-sm text-muted">{user?.email}</div></div>
      <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" />
      <ColorPicker value={color} onChange={setColor} colors={PALETTE} />
      <div className="flex gap-2"><Button onClick={save}>Salvar</Button><Button variant="outline" onClick={signOut}><LogOut size={14} />Sair</Button></div>
    </Box>)
}

function WorkspaceTab() {
  const ws = useWs(); const nav = useNavigate(); const qc = useQueryClient()
  const [name, setName] = useState(ws.ws?.name ?? ''); const [busy, setBusy] = useState(false)
  const isOwner = ws.ws?.owner_id === ws.me.id
  return (<>
    <Box title="Workspace">
      <input className={inputCls} value={name} disabled={!ws.isAdmin} onChange={(e) => setName(e.target.value)} />
      {ws.isAdmin && <Button onClick={async () => { await ws.db.update('workspaces', { id: ws.wsId }, { name: name.trim() }); ws.invalidate('workspaces'); qc.invalidateQueries({ queryKey: ['workspaces'] }); toast('Salvo', 'ok') }}>Salvar nome</Button>}
    </Box>
    <Box title="Backup" desc="Baixe todos os dados do workspace (tarefas, docs, metas, comentários…) em um arquivo JSON.">
      <Button variant="outline" loading={busy} onClick={async () => { setBusy(true); try { const d = await ws.exportAll(); downloadFile(`fenglerup-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(d, null, 2), 'application/json') } catch (e: any) { toast(e.message, 'error') } setBusy(false) }}><Download size={14} />Exportar JSON</Button>
    </Box>
    {isOwner && <Box title="Zona de perigo"><Button variant="danger" onClick={async () => { if (await askConfirm(`Excluir o workspace "${ws.ws?.name}" e TODOS os seus dados? Isso é irreversível.`)) { const { error } = await supabase.from('workspaces').delete().eq('id', ws.wsId); if (error) return toast(error.message, 'error'); localStorage.removeItem('fup-ws'); await qc.invalidateQueries({ queryKey: ['workspaces'] }); nav('/') } }}>Excluir workspace</Button></Box>}
  </>)
}

function Members() {
  const ws = useWs(); const [email, setEmail] = useState(''); const [role, setRole] = useState<Role>('member'); const [busy, setBusy] = useState(false)
  const [invites, setInvites] = useState<Invite[]>([])
  const load = async () => { if (!ws.isAdmin) return; const { data } = await supabase.from('workspace_invites').select('*').eq('workspace_id', ws.wsId); setInvites((data ?? []) as Invite[]) }
  useEffect(() => { load() }, [ws.wsId, ws.isAdmin])
  const invite = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    const { data, error } = await supabase.rpc('invite_member', { p_workspace: ws.wsId, p_email: email.trim(), p_role: role })
    setBusy(false); if (error) return toast(error.message, 'error')
    toast(data === 'added' ? 'Pessoa adicionada ao workspace!' : 'Convite criado. Quando essa pessoa criar uma conta com este e-mail, entrará automaticamente.', 'ok'); setEmail(''); ws.invalidate('workspace_members'); load()
  }
  return (<>
    {ws.isAdmin && <Box title="Convidar pessoa" desc="Se a pessoa já tem conta, é adicionada na hora. Se não, peça para criar conta com o mesmo e-mail — ela entra automaticamente.">
      <form onSubmit={invite} className="flex flex-col sm:flex-row gap-2"><input type="email" required className={inputCls} placeholder="email@exemplo.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <select className={cn(inputCls, 'sm:w-40')} value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="admin">Admin</option><option value="member">Membro</option><option value="guest">Convidado (só leitura)</option></select>
        <Button type="submit" loading={busy}>Convidar</Button></form>
      {invites.length > 0 && <div className="pt-2"><p className="text-xs uppercase text-muted mb-1">Convites pendentes</p>{invites.map((i) => <div key={i.id} className="flex items-center gap-2 text-sm py-1"><span className="flex-1">{i.email}</span><span className="text-muted">{ROLE_LABEL[i.role]}</span><button className="text-muted" onClick={async () => { await supabase.from('workspace_invites').delete().eq('id', i.id); load() }}><X size={14} /></button></div>)}</div>}
    </Box>}
    <Box title={`Membros (${ws.members.length})`}>
      {ws.members.map((m) => { const p = ws.profiles.get(m.user_id); const self = m.user_id === ws.me.id
        return <div key={m.user_id} className="flex items-center gap-3 py-1.5"><Avatar p={p} size={32} /><div className="flex-1 min-w-0"><div className="text-sm truncate">{p?.name}{self && ' (você)'}</div><div className="text-xs text-muted truncate">{p?.email}</div></div>
          {m.role === 'owner' || !ws.isAdmin || self ? <span className="text-xs text-muted">{ROLE_LABEL[m.role]}</span>
            : <select value={m.role} onChange={(e) => ws.db.update('workspace_members', { workspace_id: ws.wsId, user_id: m.user_id }, { role: e.target.value })} className="rounded-lg border border-line bg-surface2 px-2 py-1 text-sm"><option value="admin">Admin</option><option value="member">Membro</option><option value="guest">Convidado</option></select>}
          {(ws.isAdmin && m.role !== 'owner' && !self) && <button className="text-muted hover:text-red-500" onClick={async () => { if (await askConfirm(`Remover ${p?.name} do workspace?`)) ws.db.remove('workspace_members', { workspace_id: ws.wsId, user_id: m.user_id }) }}><Trash2 size={15} /></button>}
          {self && m.role !== 'owner' && <Button size="sm" variant="outline" onClick={async () => { if (await askConfirm('Sair deste workspace?')) { await ws.db.remove('workspace_members', { workspace_id: ws.wsId, user_id: m.user_id }); location.href = '/' } }}>Sair</Button>}
        </div> })}
    </Box>
  </>)
}

function Statuses() {
  const ws = useWs(); const [sid, setSid] = useState(ws.spaces[0]?.id ?? '')
  const list = (ws.statusesOfSpace.get(sid) ?? []).slice().sort((a, b) => a.position - b.position)
  const swap = async (a: Status, b: Status) => { await ws.db.update('statuses', { id: a.id }, { position: b.position }); await ws.db.update('statuses', { id: b.id }, { position: a.position }) }
  const TYPES = [['open', 'Aberto'], ['active', 'Em andamento'], ['done', 'Concluído'], ['closed', 'Fechado']]
  return (
    <Box title="Status por espaço" desc="Cada espaço tem seu próprio fluxo. “Concluído/Fechado” marcam a tarefa como finalizada.">
      <select className={inputCls} value={sid} onChange={(e) => setSid(e.target.value)}>{ws.spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <div className="space-y-1.5">{list.map((s, i) => (
        <div key={s.id} className="flex items-center gap-2 rounded-lg border border-line p-2">
          <Popover width={200} button={({ toggle }) => <button onClick={toggle} className="size-6 rounded-full shrink-0 border border-line" style={{ background: s.color }} />}>{(close) => <div className="p-3"><ColorPicker value={s.color} colors={PALETTE} onChange={(c) => { ws.db.update('statuses', { id: s.id }, { color: c }); close() }} /></div>}</Popover>
          <input defaultValue={s.name} disabled={!ws.canWrite} className="flex-1 min-w-0 bg-transparent text-sm outline-none" onBlur={(e) => e.target.value.trim() && e.target.value !== s.name && ws.db.update('statuses', { id: s.id }, { name: e.target.value.trim() })} />
          <select value={s.type} disabled={!ws.canWrite} onChange={(e) => ws.db.update('statuses', { id: s.id }, { type: e.target.value })} className="rounded-md border border-line bg-surface2 px-1.5 py-1 text-xs">{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <button disabled={i === 0} className="text-muted disabled:opacity-30" onClick={() => swap(s, list[i - 1])}><ArrowUp size={14} /></button>
          <button disabled={i === list.length - 1} className="text-muted disabled:opacity-30" onClick={() => swap(s, list[i + 1])}><ArrowDown size={14} /></button>
          <button className="text-muted hover:text-red-500" onClick={async () => { if (list.length <= 1) return toast('O espaço precisa de ao menos um status', 'error'); if (await askConfirm(`Excluir o status "${s.name}"? Tarefas com ele ficarão sem status.`)) ws.db.remove('statuses', { id: s.id }).then(() => ws.invalidate('tasks')) }}><Trash2 size={14} /></button>
        </div>))}</div>
      {ws.canWrite && <Button variant="outline" size="sm" onClick={async () => { const n = await askText({ title: 'Novo status' }); if (n) ws.db.insert('statuses', { space_id: sid, name: n, color: PALETTE[list.length % PALETTE.length], type: 'active', position: (list.at(-1)?.position ?? 0) + 1 }) }}><Plus size={13} />Novo status</Button>}
    </Box>)
}

function Tags() {
  const ws = useWs()
  return (
    <Box title="Tags">
      {ws.tags.map((t) => <div key={t.id} className="flex items-center gap-2 py-1">
        <Popover width={200} button={({ toggle }) => <button onClick={toggle} className="size-6 rounded-full border border-line" style={{ background: t.color }} />}>{(close) => <div className="p-3"><ColorPicker value={t.color} colors={PALETTE} onChange={(c) => { ws.db.update('tags', { id: t.id }, { color: c }); close() }} /></div>}</Popover>
        <input defaultValue={t.name} className="flex-1 bg-transparent text-sm outline-none" onBlur={(e) => e.target.value.trim() && e.target.value !== t.name && ws.db.update('tags', { id: t.id }, { name: e.target.value.trim() })} />
        <button className="text-muted hover:text-red-500" onClick={async () => { if (await askConfirm(`Excluir a tag "${t.name}"?`)) ws.db.remove('tags', { id: t.id }).then(() => ws.invalidate('task_tags')) }}><Trash2 size={14} /></button></div>)}
      {!ws.tags.length && <p className="text-sm text-muted">Nenhuma tag. Crie tags direto dentro de uma tarefa ou aqui.</p>}
      <Button variant="outline" size="sm" onClick={async () => { const n = await askText({ title: 'Nova tag' }); if (n) ws.db.insert('tags', { workspace_id: ws.wsId, name: n, color: PALETTE[ws.tags.length % PALETTE.length] }) }}><Plus size={13} />Nova tag</Button>
    </Box>)
}

const FTYPES: [FieldType, string][] = [['text', 'Texto'], ['number', 'Número'], ['money', 'Dinheiro'], ['date', 'Data'], ['select', 'Lista de opções'], ['checkbox', 'Checkbox'], ['url', 'Link'], ['email', 'E-mail'], ['phone', 'Telefone']]
function Fields() {
  const ws = useWs(); const [name, setName] = useState(''); const [type, setType] = useState<FieldType>('text'); const [opts, setOpts] = useState('')
  const add = async () => {
    if (!name.trim()) return
    const options = type === 'select' ? opts.split(',').map((s) => s.trim()).filter(Boolean).map((label, i) => ({ id: 'o' + i + Date.now().toString(36), label })) : []
    if (type === 'select' && !options.length) return toast('Informe as opções separadas por vírgula', 'error')
    await ws.db.insert('custom_fields', { workspace_id: ws.wsId, name: name.trim(), type, options, position: ws.fields.length }); setName(''); setOpts('')
  }
  return (
    <Box title="Campos personalizados" desc="Campos extras que aparecem em todas as tarefas (ex.: Cliente, Valor, Origem do lead).">
      {ws.fields.map((f: CustomField) => <div key={f.id} className="flex items-center gap-2 py-1 text-sm"><span className="flex-1">{f.name}</span><span className="text-muted text-xs">{FTYPES.find((x) => x[0] === f.type)?.[1]}{f.type === 'select' ? ': ' + f.options.map((o) => o.label).join(', ') : ''}</span>
        <button className="text-muted hover:text-red-500" onClick={async () => { if (await askConfirm(`Excluir o campo "${f.name}" e seus valores?`)) ws.db.remove('custom_fields', { id: f.id }).then(() => ws.invalidate('task_field_values')) }}><Trash2 size={14} /></button></div>)}
      {ws.canWrite && <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-line"><input className={inputCls} placeholder="Nome do campo" value={name} onChange={(e) => setName(e.target.value)} />
        <select className={cn(inputCls, 'sm:w-44')} value={type} onChange={(e) => setType(e.target.value as FieldType)}>{FTYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        {type === 'select' && <input className={inputCls} placeholder="Opções: A, B, C" value={opts} onChange={(e) => setOpts(e.target.value)} />}<Button onClick={add}>Adicionar</Button></div>}
    </Box>)
}

function Automations() {
  const ws = useWs()
  const [trigger, setTrigger] = useState<Automation['trigger_type']>('status_changed'); const [statusId, setStatusId] = useState(ws.statuses[0]?.id ?? '')
  const [listId, setListId] = useState(''); const [action, setAction] = useState<Automation['action_type']>('set_priority')
  const [prioV, setPrioV] = useState(3); const [setStatusV, setSetStatusV] = useState(ws.statuses[0]?.id ?? ''); const [userId, setUserId] = useState(ws.people[0]?.id ?? ''); const [tagId, setTagId] = useState(ws.tags[0]?.id ?? ''); const [days, setDays] = useState(3)
  const stOpts = ws.spaces.map((s) => <optgroup key={s.id} label={s.name}>{(ws.statusesOfSpace.get(s.id) ?? []).map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}</optgroup>)
  const describe = (a: Automation) => {
    const t = a.trigger_type === 'task_created' ? 'Quando uma tarefa for criada' : `Quando o status mudar para “${ws.statusById.get(a.trigger_config.status_id)?.name ?? '?'}”`
    const w = a.list_id ? ` na lista “${ws.listById.get(a.list_id)?.name}”` : ''
    const c = a.action_config
    const x = a.action_type === 'set_priority' ? `definir prioridade ${PRIORITIES[c.priority]?.label}` : a.action_type === 'set_status' ? `mudar status para “${ws.statusById.get(c.status_id)?.name ?? '?'}”` : a.action_type === 'assign' ? `atribuir a ${ws.profiles.get(c.user_id)?.name ?? '?'}` : a.action_type === 'add_tag' ? `adicionar a tag “${ws.tagById.get(c.tag_id)?.name ?? '?'}”` : `definir prazo para ${c.days} dia(s) a partir de hoje`
    return `${t}${w} → ${x}`
  }
  const create = async () => {
    const trigger_config = trigger === 'status_changed' ? { status_id: statusId } : {}
    const action_config = action === 'set_priority' ? { priority: prioV } : action === 'set_status' ? { status_id: setStatusV } : action === 'assign' ? { user_id: userId } : action === 'add_tag' ? { tag_id: tagId } : { days }
    if ((trigger === 'status_changed' && !statusId) || (action === 'assign' && !userId) || (action === 'add_tag' && !tagId)) return toast('Preencha todos os campos da automação', 'error')
    await ws.db.insert('automations', { workspace_id: ws.wsId, list_id: listId || null, name: 'Automação', trigger_type: trigger, trigger_config, action_type: action, action_config })
  }
  return (<>
    <Box title="Automações ativas" desc="Regras executadas automaticamente no banco de dados sempre que o gatilho acontece.">
      {ws.automations.map((a) => <div key={a.id} className="flex items-center gap-3 rounded-lg border border-line p-3 text-sm"><span className="flex-1">{describe(a)}</span>
        <label className="flex items-center gap-1 text-xs text-muted"><input type="checkbox" className="accent-[var(--brand)]" checked={a.enabled} disabled={!ws.canWrite} onChange={(e) => ws.db.update('automations', { id: a.id }, { enabled: e.target.checked })} />Ativa</label>
        {ws.canWrite && <button className="text-muted hover:text-red-500" onClick={() => ws.db.remove('automations', { id: a.id })}><Trash2 size={14} /></button>}</div>)}
      {!ws.automations.length && <Empty title="Nenhuma automação ainda" />}
    </Box>
    {ws.canWrite && <Box title="Nova automação">
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-2"><p className="text-xs uppercase text-muted">Quando</p>
          <select className={inputCls} value={trigger} onChange={(e) => setTrigger(e.target.value as any)}><option value="status_changed">O status mudar para…</option><option value="task_created">Uma tarefa for criada</option></select>
          {trigger === 'status_changed' && <select className={inputCls} value={statusId} onChange={(e) => setStatusId(e.target.value)}>{stOpts}</select>}
          <select className={inputCls} value={listId} onChange={(e) => setListId(e.target.value)}><option value="">Em todas as listas</option>{ws.lists.map((l) => <option key={l.id} value={l.id}>{ws.spaceById.get(l.space_id)?.name} / {l.name}</option>)}</select></div>
        <div className="space-y-2"><p className="text-xs uppercase text-muted">Então</p>
          <select className={inputCls} value={action} onChange={(e) => setAction(e.target.value as any)}><option value="set_priority">Definir prioridade</option><option value="set_status">Mudar status</option><option value="assign">Atribuir a alguém</option><option value="add_tag">Adicionar tag</option><option value="set_due_in_days">Definir prazo (dias a partir de hoje)</option></select>
          {action === 'set_priority' && <select className={inputCls} value={prioV} onChange={(e) => setPrioV(+e.target.value)}>{PRIORITIES.map((p) => <option key={p.v} value={p.v}>{p.label}</option>)}</select>}
          {action === 'set_status' && <select className={inputCls} value={setStatusV} onChange={(e) => setSetStatusV(e.target.value)}>{stOpts}</select>}
          {action === 'assign' && <select className={inputCls} value={userId} onChange={(e) => setUserId(e.target.value)}>{ws.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
          {action === 'add_tag' && <select className={inputCls} value={tagId} onChange={(e) => setTagId(e.target.value)}>{ws.tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
          {action === 'set_due_in_days' && <input type="number" min={0} className={inputCls} value={days} onChange={(e) => setDays(+e.target.value)} />}</div>
      </div>
      <Button onClick={create}><Plus size={14} />Criar automação</Button>
    </Box>}
  </>)
}
