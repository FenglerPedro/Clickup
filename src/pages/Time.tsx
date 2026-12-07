import { useMemo, useState } from 'react'
import { addDays, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Download, Plus, Trash2, Timer } from 'lucide-react'
import { useWs } from '../lib/data'
import { useUi } from '../lib/ui'
import { Avatar, Button, Empty, IconBtn, inputCls, Modal, toast } from '../components/ui'
import { TaskPicker } from '../components/pickers'
import { csvCell, downloadFile, fmtDuration, parseEstimate, todayStr, ymd } from '../lib/utils'
import { weekStart } from '../views/common'

export default function Time() {
  const ws = useWs(); const ui = useUi()
  const [start, setStart] = useState(weekStart(new Date())); const [who, setWho] = useState<string>(ws.me.id); const [add, setAdd] = useState(false)
  const end = addDays(start, 6); const a = ymd(start), b = ymd(end)
  const entries = useMemo(() => ws.timeEntries.filter((e) => e.ended_at && (who === 'all' || e.user_id === who) && e.started_at.slice(0, 10) >= a && e.started_at.slice(0, 10) <= b).sort((x, y) => y.started_at.localeCompare(x.started_at)), [ws.timeEntries, who, a, b])
  const total = entries.reduce((s, e) => s + e.seconds, 0)
  const byDay = new Map<string, typeof entries>(); for (const e of entries) { const k = e.started_at.slice(0, 10); (byDay.get(k) ?? byDay.set(k, []).get(k)!).push(e) }
  const byTask = new Map<string, number>(); for (const e of entries) byTask.set(e.task_id, (byTask.get(e.task_id) ?? 0) + e.seconds)
  const byUser = new Map<string, number>(); for (const e of entries) byUser.set(e.user_id, (byUser.get(e.user_id) ?? 0) + e.seconds)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i)); const maxDay = Math.max(1, ...days.map((d) => (byDay.get(ymd(d)) ?? []).reduce((s, e) => s + e.seconds, 0)))
  const exportCsv = () => {
    const rows = [['Data', 'Pessoa', 'Tarefa', 'Lista', 'Duração (h)', 'Nota']]
    for (const e of entries) { const t = ws.taskById.get(e.task_id); rows.push([e.started_at.slice(0, 10), ws.profiles.get(e.user_id)?.name ?? '', t?.title ?? '', ws.listById.get(t?.list_id ?? '')?.name ?? '', (e.seconds / 3600).toFixed(2).replace('.', ','), e.note]) }
    downloadFile(`tempo-${a}_${b}.csv`, '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\n'), 'text/csv')
  }
  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 pb-28 space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-bold flex-1 min-w-32">Controle de tempo</h1>
        <select value={who} onChange={(e) => setWho(e.target.value)} className="rounded-lg border border-line bg-surface2 px-2 py-1.5 text-sm"><option value={ws.me.id}>Meu tempo</option><option value="all">Toda a equipe</option>{ws.people.filter((p) => p.id !== ws.me.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <Button variant="outline" size="sm" onClick={exportCsv}><Download size={13} />CSV</Button>
        {ws.canWrite && <Button size="sm" onClick={() => setAdd(true)}><Plus size={13} />Lançar</Button>}
      </div>
      <div className="flex items-center gap-2">
        <IconBtn onClick={() => setStart(addDays(start, -7))} title="Semana anterior"><ChevronLeft size={18} /></IconBtn>
        <span className="text-sm font-medium capitalize">{format(start, "d MMM", { locale: ptBR })} – {format(end, "d MMM yyyy", { locale: ptBR })}</span>
        <IconBtn onClick={() => setStart(addDays(start, 7))} title="Próxima semana"><ChevronRight size={18} /></IconBtn>
        <Button size="sm" variant="ghost" onClick={() => setStart(weekStart(new Date()))}>Esta semana</Button>
        <span className="ml-auto text-sm text-muted">Total: <b className="text-fg text-lg">{fmtDuration(total, true) || '0m'}</b></span>
      </div>
      <div className="grid grid-cols-7 gap-2">
        {days.map((d) => { const s = (byDay.get(ymd(d)) ?? []).reduce((x, e) => x + e.seconds, 0)
          return <div key={d.toISOString()} className="rounded-xl border border-line bg-surface p-2 text-center"><div className="text-[10px] uppercase text-muted">{format(d, 'EEE', { locale: ptBR })}</div>
            <div className="h-16 flex items-end justify-center my-1"><div className="w-5 rounded-t bg-brand/80" style={{ height: `${(s / maxDay) * 100}%`, minHeight: s ? 3 : 0 }} /></div>
            <div className="text-[11px] font-medium">{s ? fmtDuration(s, true) : '–'}</div></div> })}
      </div>
      {who === 'all' && byUser.size > 0 && <div className="flex flex-wrap gap-2">{[...byUser].map(([u, s]) => <span key={u} className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-sm"><Avatar p={ws.profiles.get(u)} size={20} />{ws.profiles.get(u)?.name.split(' ')[0]} <b>{fmtDuration(s, true)}</b></span>)}</div>}
      {!entries.length && <Empty icon={<Timer size={36} />} title="Nenhum registro nesta semana">Abra uma tarefa e clique em “Iniciar”, ou use “Lançar” para registrar manualmente.</Empty>}
      <div className="space-y-4">
        {[...byDay].map(([day, es]) => (
          <section key={day} className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="px-3 py-2 text-sm font-semibold flex border-b border-line capitalize"><span className="flex-1">{format(new Date(day + 'T00:00:00'), "EEEE, d 'de' MMMM", { locale: ptBR })}</span><span>{fmtDuration(es.reduce((s, e) => s + e.seconds, 0), true)}</span></div>
            {es.map((e) => { const t = ws.taskById.get(e.task_id)
              return <div key={e.id} className="flex items-center gap-3 px-3 py-2 border-b border-line/60 last:border-0 text-sm">
                {who === 'all' && <Avatar p={ws.profiles.get(e.user_id)} size={22} />}
                <button className="flex-1 min-w-0 text-left" onClick={() => t && ui.openTask(t.id)}><div className="truncate hover:text-brand">{t?.title ?? 'Tarefa removida'}</div><div className="text-xs text-muted truncate">{ws.listById.get(t?.list_id ?? '')?.name}{e.note ? ' · ' + e.note : ''} · {format(new Date(e.started_at), 'HH:mm')}</div></button>
                <span className="tabular-nums font-medium">{fmtDuration(e.seconds, true)}</span>
                {(e.user_id === ws.me.id || ws.isAdmin) && <IconBtn title="Excluir" onClick={() => ws.db.remove('time_entries', { id: e.id })}><Trash2 size={13} /></IconBtn>}
              </div> })}
          </section>))}
      </div>
      {byTask.size > 0 && <section className="rounded-xl border border-line bg-surface overflow-hidden"><div className="px-3 py-2 text-sm font-semibold border-b border-line">Por tarefa</div>
        {[...byTask].sort((x, y) => y[1] - x[1]).slice(0, 15).map(([id, s]) => { const t = ws.taskById.get(id); return <div key={id} className="flex items-center px-3 py-2 text-sm border-b border-line/60 last:border-0"><button className="flex-1 text-left truncate hover:text-brand" onClick={() => t && ui.openTask(id)}>{t?.title ?? '—'}</button><span className="tabular-nums">{fmtDuration(s, true)}</span></div> })}</section>}
      {add && <ManualEntry onClose={() => setAdd(false)} />}
    </div>
  )
}

function ManualEntry({ onClose }: { onClose: () => void }) {
  const ws = useWs(); const [task, setTask] = useState<string>(''); const [dur, setDur] = useState(''); const [date, setDate] = useState(todayStr()); const [note, setNote] = useState('')
  const t = ws.taskById.get(task)
  return (
    <Modal onClose={onClose} title="Lançar tempo" size="md">
      <div className="p-4 pt-0 space-y-3">
        <TaskPicker exclude={[]} onPick={setTask}><button className={`${inputCls} text-left`}>{t ? t.title : 'Escolher tarefa…'}</button></TaskPicker>
        <div className="grid grid-cols-2 gap-3"><input className={inputCls} placeholder="Duração: 1h 30m" value={dur} onChange={(e) => setDur(e.target.value)} /><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <input className={inputCls} placeholder="Nota (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button onClick={async () => { const m = parseEstimate(dur); if (!task || !m) return toast('Escolha a tarefa e informe a duração (ex.: 1h 30m)', 'error')
            const s = new Date(date + 'T09:00:00'); await ws.db.insert('time_entries', { task_id: task, started_at: s.toISOString(), ended_at: new Date(s.getTime() + m * 60000).toISOString(), seconds: m * 60, note }); onClose() }}>Salvar</Button></div>
      </div>
    </Modal>)
}
