import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, FileText, Plus, Trash2, ChevronRight, ChevronDown, Link2, FilePlus2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useWs } from '../lib/data'
import { askConfirm, askText, Button, Empty, IconBtn, Spinner, toast } from '../components/ui'
import { MdEditor } from '../components/Markdown'
import { cn, fmtAgo } from '../lib/utils'
import type { Doc } from '../lib/types'

export default function Docs() {
  const { docId } = useParams(); const ws = useWs(); const nav = useNavigate(); const base = `/w/${ws.wsId}/docs`
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const create = async (parent: string | null) => {
    const [d] = await ws.db.insert('docs', { workspace_id: ws.wsId, title: 'Sem título', parent_id: parent })
    if (parent) setOpen({ ...open, [parent]: true })
    nav(`${base}/${d.id}`)
  }
  const roots = ws.docs.filter((d) => !d.parent_id)
  const Node = ({ d, depth }: { d: Doc; depth: number }) => {
    const kids = ws.docs.filter((x) => x.parent_id === d.id); const on = d.id === docId
    return (
      <div>
        <div className={cn('group flex items-center rounded-lg hover:bg-hover pr-1', on && 'bg-brand-soft text-brand')} style={{ paddingLeft: depth * 14 }}>
          <button className="p-1 text-muted" onClick={() => setOpen({ ...open, [d.id]: !open[d.id] })}>{kids.length ? (open[d.id] ? <ChevronDown size={13} /> : <ChevronRight size={13} />) : <span className="w-[13px] inline-block" />}</button>
          <button onClick={() => nav(`${base}/${d.id}`)} className="flex-1 flex items-center gap-2 py-1.5 text-sm text-left min-w-0"><span>{d.icon ?? '📄'}</span><span className="truncate">{d.title || 'Sem título'}</span></button>
          {ws.canWrite && <button title="Subpágina" onClick={() => create(d.id)} className="opacity-0 group-hover:opacity-100 text-muted hover:text-brand p-1"><Plus size={14} /></button>}
        </div>
        {open[d.id] && kids.map((k) => <Node key={k.id} d={k} depth={depth + 1} />)}
      </div>)
  }
  return (
    <div className="h-full flex">
      <aside className={cn('w-full md:w-72 shrink-0 border-r border-line bg-surface flex-col', docId ? 'hidden md:flex' : 'flex')}>
        <div className="flex items-center px-4 py-3"><h1 className="font-bold text-lg flex-1">Docs</h1>{ws.canWrite && <Button size="sm" onClick={() => create(null)}><Plus size={13} />Novo</Button>}</div>
        <div className="flex-1 overflow-y-auto px-2 pb-4">{roots.map((d) => <Node key={d.id} d={d} depth={0} />)}{!roots.length && <p className="text-sm text-muted px-3 py-4">Nenhum doc ainda. Use docs para wikis, processos, atas e notas.</p>}</div>
      </aside>
      <section className={cn('flex-1 min-w-0', !docId && 'hidden md:block')}>
        {docId ? <Editor key={docId} id={docId} onBack={() => nav(base)} /> : <Empty icon={<FileText size={40} />} title="Selecione ou crie um doc" />}
      </section>
    </div>
  )
}

function Editor({ id, onBack }: { id: string; onBack: () => void }) {
  const ws = useWs(); const nav = useNavigate()
  const q = useQuery({ queryKey: ['t', ws.wsId, 'doc', id], queryFn: async () => (await supabase.from('docs').select('*').eq('id', id).maybeSingle()).data as Doc | null, staleTime: Infinity })
  const [title, setTitle] = useState(''); const [content, setContent] = useState(''); const [state, setState] = useState<'saved' | 'saving' | 'dirty'>('saved')
  const loaded = useRef(false); const timer = useRef<any>(null)
  useEffect(() => { if (q.data && !loaded.current) { loaded.current = true; setTitle(q.data.title); setContent(q.data.content ?? '') } }, [q.data])
  const save = async (t: string, c: string) => {
    setState('saving'); const { error } = await supabase.from('docs').update({ title: t, content: c }).eq('id', id)
    if (error) toast(error.message, 'error'); else { setState('saved'); ws.invalidate('docs') }
  }
  const change = (t: string, c: string) => { setState('dirty'); clearTimeout(timer.current); timer.current = setTimeout(() => save(t, c), 900) }
  useEffect(() => () => clearTimeout(timer.current), [])
  if (q.isLoading) return <div className="p-10 flex justify-center"><Spinner /></div>
  if (!q.data) return <Empty title="Doc não encontrado" />
  const d = q.data
  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-line">
        <IconBtn className="md:hidden" onClick={onBack} title="Voltar"><ArrowLeft size={18} /></IconBtn>
        <span className="text-xs text-muted flex-1">{state === 'saving' ? 'Salvando…' : state === 'dirty' ? 'Editando…' : `Salvo · ${fmtAgo(d.updated_at)}`}</span>
        <IconBtn title="Copiar link" onClick={() => { navigator.clipboard?.writeText(location.href); toast('Link copiado', 'ok') }}><Link2 size={16} /></IconBtn>
        {ws.canWrite && <IconBtn title="Excluir" onClick={async () => { if (await askConfirm(`Excluir "${title}" e suas subpáginas?`)) { await ws.db.remove('docs', { id }); onBack() } }}><Trash2 size={16} /></IconBtn>}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-3xl mx-auto p-4 sm:p-8 h-full flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <button disabled={!ws.canWrite} className="text-4xl" title="Trocar ícone" onClick={async () => { const e = await askText({ title: 'Ícone (emoji)', value: d.icon ?? '📄' }); if (e) { await ws.db.update('docs', { id }, { icon: e }); q.refetch() } }}>{d.icon ?? '📄'}</button>
            <input value={title} disabled={!ws.canWrite} onChange={(e) => { setTitle(e.target.value); change(e.target.value, content) }} placeholder="Título" className="flex-1 bg-transparent text-3xl font-bold outline-none min-w-0" />
          </div>
          <div className="flex-1 min-h-[50vh]"><MdEditor big readOnly={!ws.canWrite} value={content} onChange={(v) => { setContent(v); change(title, v) }} placeholder="Comece a escrever… Markdown é suportado (títulos, listas, tabelas, - [ ] tarefas)" minRows={20} /></div>
        </div>
      </div>
    </div>
  )
}
