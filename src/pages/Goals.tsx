import { useState } from 'react'
import { Plus, Target, Trash2, X, Flag } from 'lucide-react'
import { useWs } from '../lib/data'
import { askConfirm, Button, ColorPicker, Empty, IconBtn, inputCls, Modal } from '../components/ui'
import { cn, fmtDate, fmtMoney, PALETTE } from '../lib/utils'
import type { Goal, GoalTarget } from '../lib/types'

export default function Goals() {
  const ws = useWs(); const [modal, setModal] = useState(false)
  const targetPct = (t: GoalTarget) => {
    if (t.kind === 'boolean') return t.current_value >= 1 ? 1 : 0
    if (t.kind === 'list') { const ts = ws.tasks.filter((x) => x.list_id === t.list_id && !x.parent_id && !x.archived); return ts.length ? ts.filter((x) => ws.isDone(x)).length / ts.length : 0 }
    const span = t.target_value - t.start_value; return span === 0 ? 0 : Math.max(0, Math.min(1, (t.current_value - t.start_value) / span))
  }
  const goalPct = (g: Goal) => { const ts = ws.targets.filter((t) => t.goal_id === g.id); return ts.length ? ts.reduce((a, t) => a + targetPct(t), 0) / ts.length : 0 }
  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 pb-28 space-y-5">
      <div className="flex items-center"><h1 className="text-2xl font-bold flex-1">Metas</h1>{ws.canWrite && <Button onClick={() => setModal(true)}><Plus size={15} />Nova meta</Button>}</div>
      {!ws.goals.length && <Empty icon={<Target size={40} />} title="Nenhuma meta ainda">Defina objetivos mensuráveis: faturamento, número de clientes, entregas de projetos…</Empty>}
      <div className="grid md:grid-cols-2 gap-4">{ws.goals.map((g) => <GoalCard key={g.id} g={g} pct={goalPct(g)} targetPct={targetPct} />)}</div>
      {modal && <GoalModal onClose={() => setModal(false)} />}
    </div>
  )
}

function GoalCard({ g, pct, targetPct }: { g: Goal; pct: number; targetPct: (t: GoalTarget) => number }) {
  const ws = useWs(); const [add, setAdd] = useState(false)
  const ts = ws.targets.filter((t) => t.goal_id === g.id)
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="size-10 rounded-xl flex items-center justify-center text-white shrink-0" style={{ background: g.color }}><Flag size={18} /></div>
        <div className="flex-1 min-w-0"><h3 className="font-semibold truncate">{g.name}</h3>{g.description && <p className="text-xs text-muted line-clamp-2">{g.description}</p>}{g.due_date && <p className="text-xs text-muted mt-0.5">Prazo: {fmtDate(g.due_date, true)}</p>}</div>
        <div className="text-right"><div className="text-xl font-bold">{Math.round(pct * 100)}%</div></div>
        {ws.canWrite && <IconBtn title="Excluir meta" onClick={async () => { if (await askConfirm(`Excluir a meta "${g.name}"?`)) ws.db.remove('goals', { id: g.id }) }}><Trash2 size={14} /></IconBtn>}
      </div>
      <div className="h-2 rounded-full bg-surface2 overflow-hidden"><div className="h-full transition-all" style={{ width: `${pct * 100}%`, background: g.color }} /></div>
      <div className="space-y-2">
        {ts.map((t) => {
          const p = targetPct(t)
          return (
            <div key={t.id} className="rounded-lg bg-surface2/60 p-2.5">
              <div className="flex items-center gap-2 text-sm"><span className="flex-1 truncate">{t.name}</span><span className="text-xs text-muted">{Math.round(p * 100)}%</span>
                {ws.canWrite && <button className="text-muted" onClick={() => ws.db.remove('goal_targets', { id: t.id })}><X size={13} /></button>}</div>
              <div className="h-1.5 rounded-full bg-surface overflow-hidden my-1.5"><div className="h-full bg-brand" style={{ width: `${p * 100}%` }} /></div>
              {t.kind === 'boolean' ? <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" disabled={!ws.canWrite} className="accent-[var(--brand)]" checked={t.current_value >= 1} onChange={(e) => ws.db.update('goal_targets', { id: t.id }, { current_value: e.target.checked ? 1 : 0 })} />Concluído</label>
                : t.kind === 'list' ? <p className="text-xs text-muted">Lista: {ws.listById.get(t.list_id ?? '')?.name ?? '—'} (automático pelas tarefas concluídas)</p>
                : <div className="flex items-center gap-2 text-xs text-muted">
                    <input type="number" step="any" disabled={!ws.canWrite} defaultValue={t.current_value} key={t.current_value} className="w-28 rounded-md border border-line bg-surface px-2 py-1 text-fg" onBlur={(e) => { const v = Number(e.target.value); if (v !== t.current_value) ws.db.update('goal_targets', { id: t.id }, { current_value: v }) }} />
                    <span>de {t.kind === 'currency' ? fmtMoney(t.target_value) : t.target_value}</span></div>}
            </div>)
        })}
      </div>
      {ws.canWrite && <Button variant="ghost" size="sm" onClick={() => setAdd(true)}><Plus size={12} />Adicionar alvo</Button>}
      {add && <TargetModal goal={g} onClose={() => setAdd(false)} />}
    </div>
  )
}

function GoalModal({ onClose }: { onClose: () => void }) {
  const ws = useWs(); const [name, setName] = useState(''); const [desc, setDesc] = useState(''); const [due, setDue] = useState(''); const [color, setColor] = useState(PALETTE[1])
  return (
    <Modal onClose={onClose} title="Nova meta" size="md">
      <form className="p-4 pt-0 space-y-3" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; await ws.db.insert('goals', { workspace_id: ws.wsId, name: name.trim(), description: desc, due_date: due || null, color }); onClose() }}>
        <input autoFocus className={inputCls} placeholder="Nome da meta (ex.: Faturar R$ 100 mil no trimestre)" value={name} onChange={(e) => setName(e.target.value)} />
        <textarea className={inputCls} rows={3} placeholder="Descrição (opcional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
        <label className="text-xs text-muted block">Prazo<input type="date" className={cn(inputCls, 'mt-1')} value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <ColorPicker value={color} onChange={setColor} colors={PALETTE} />
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit">Criar</Button></div>
      </form>
    </Modal>)
}

function TargetModal({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const ws = useWs(); const [name, setName] = useState(''); const [kind, setKind] = useState<GoalTarget['kind']>('number'); const [start, setStart] = useState('0'); const [target, setTarget] = useState('100'); const [listId, setListId] = useState(ws.lists[0]?.id ?? '')
  return (
    <Modal onClose={onClose} title="Novo alvo" size="md" z={60}>
      <form className="p-4 pt-0 space-y-3" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return
        await ws.db.insert('goal_targets', { goal_id: goal.id, name: name.trim(), kind, start_value: +start || 0, target_value: +target || 0, current_value: +start || 0, list_id: kind === 'list' ? listId : null }); onClose() }}>
        <input autoFocus className={inputCls} placeholder="Nome do alvo" value={name} onChange={(e) => setName(e.target.value)} />
        <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as any)}><option value="number">Número</option><option value="currency">Valor (R$)</option><option value="boolean">Concluído / não concluído</option><option value="list">Tarefas de uma lista (automático)</option></select>
        {(kind === 'number' || kind === 'currency') && <div className="grid grid-cols-2 gap-3"><label className="text-xs text-muted">Valor inicial<input type="number" className={cn(inputCls, 'mt-1')} value={start} onChange={(e) => setStart(e.target.value)} /></label><label className="text-xs text-muted">Valor alvo<input type="number" className={cn(inputCls, 'mt-1')} value={target} onChange={(e) => setTarget(e.target.value)} /></label></div>}
        {kind === 'list' && <select className={inputCls} value={listId} onChange={(e) => setListId(e.target.value)}>{ws.lists.map((l) => <option key={l.id} value={l.id}>{ws.spaceById.get(l.space_id)?.name} / {l.name}</option>)}</select>}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button><Button type="submit">Adicionar</Button></div>
      </form>
    </Modal>)
}
