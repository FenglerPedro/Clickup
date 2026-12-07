import { useEffect, useMemo, useRef, useState } from 'react'
import { addDays, differenceInCalendarDays, format, startOfMonth } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { GanttChart } from 'lucide-react'
import { useWs } from '../lib/data'
import { useUi } from '../lib/ui'
import { Empty } from '../components/ui'
import { cn, toDate, todayStr, ymd } from '../lib/utils'
import type { Task } from '../lib/types'
import type { ViewProps } from './common'

const ZOOM = { dia: 34, semana: 14, mês: 5 } as const
const ROW = 38

export default function GanttView(p: ViewProps) {
  const ws = useWs(); const ui = useUi()
  const [zoom, setZoom] = useState<keyof typeof ZOOM>('semana')
  const dw = ZOOM[zoom]
  const [drag, setDrag] = useState<{ id: string; mode: 'move' | 'left' | 'right'; x0: number; s: Date; e: Date; d: number; moved: boolean } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const dated = useMemo(() => p.tasks.filter((t) => (t.start_date || t.due_date)).sort((a, b) => (a.start_date ?? a.due_date!).localeCompare(b.start_date ?? b.due_date!)), [p.tasks])
  const undated = p.tasks.filter((t) => !t.start_date && !t.due_date && !ws.isDone(t))
  const span = (t: Task) => { const s = toDate(t.start_date ?? t.due_date)!; const e = toDate(t.due_date ?? t.start_date)!; return s <= e ? { s, e } : { s: e, e: s } }

  const [min, max] = useMemo(() => {
    let lo = addDays(new Date(), -10), hi = addDays(new Date(), 45)
    for (const t of dated) { const { s, e } = span(t); if (s < lo) lo = s; if (e > hi) hi = e }
    return [addDays(lo, -4), addDays(hi, 10)]
  }, [dated])
  const total = differenceInCalendarDays(max, min) + 1
  const X = (d: Date) => differenceInCalendarDays(d, min) * dw

  useEffect(() => { scroller.current && (scroller.current.scrollLeft = Math.max(0, X(new Date()) - 120)) }, [zoom, dated.length === 0])

  useEffect(() => {
    if (!drag) return
    const mv = (e: PointerEvent) => setDrag((d) => d && { ...d, d: Math.round((e.clientX - d.x0) / dw), moved: d.moved || Math.abs(e.clientX - d.x0) > 4 })
    const up = () => {
      setDrag((d) => {
        if (d && d.moved && d.d !== 0) {
          let s = d.s, e = d.e
          if (d.mode === 'move') { s = addDays(s, d.d); e = addDays(e, d.d) } else if (d.mode === 'left') { s = addDays(s, Math.min(d.d, differenceInCalendarDays(e, s))) } else { e = addDays(e, Math.max(d.d, -differenceInCalendarDays(e, s))) }
          ws.updateTask(d.id, { start_date: ymd(s), due_date: ymd(e) })
        } else if (d && !d.moved) ui.openTask(d.id)
        return null
      })
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
    return () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up) }
  }, [drag?.id, dw])

  if (!p.tasks.length) return <Empty icon={<GanttChart size={36} />} title="Nenhuma tarefa" />

  const days = Array.from({ length: total }, (_, i) => addDays(min, i))
  const months: { label: string; left: number; w: number }[] = []
  for (let m = startOfMonth(min); m <= max; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const a = m < min ? min : m; const nx = new Date(m.getFullYear(), m.getMonth() + 1, 1); const b = nx > max ? addDays(max, 1) : nx
    months.push({ label: format(m, 'MMM yyyy', { locale: ptBR }), left: X(a), w: differenceInCalendarDays(b, a) * dw })
  }
  const rowY = new Map(dated.map((t, i) => [t.id, i * ROW]))
  const bar = (t: Task) => {
    let { s, e } = span(t)
    if (drag?.id === t.id && drag.moved) { if (drag.mode === 'move') { s = addDays(s, drag.d); e = addDays(e, drag.d) } else if (drag.mode === 'left') s = addDays(s, Math.min(drag.d, differenceInCalendarDays(e, s))); else e = addDays(e, Math.max(drag.d, -differenceInCalendarDays(e, s))) }
    return { left: X(s), width: Math.max(dw, (differenceInCalendarDays(e, s) + 1) * dw) }
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-1 px-4 py-2 text-xs">
        <span className="text-muted mr-1">Zoom</span>
        {(Object.keys(ZOOM) as (keyof typeof ZOOM)[]).map((z) => <button key={z} onClick={() => setZoom(z)} className={cn('rounded-md px-2 py-1 capitalize', zoom === z ? 'bg-brand-soft text-brand font-medium' : 'text-muted hover:bg-hover')}>{z}</button>)}
        <span className="ml-auto text-muted hidden sm:block">Arraste as barras para mudar as datas</span>
      </div>
      <div ref={scroller} className="flex-1 overflow-auto relative border-t border-line select-none">
        <div style={{ width: 220 + total * dw, minHeight: '100%' }} className="relative">
          {/* cabeçalho */}
          <div className="sticky top-0 z-20 flex bg-surface border-b border-line" style={{ height: 52 }}>
            <div className="sticky left-0 z-30 bg-surface border-r border-line shrink-0 flex items-end px-3 pb-1 text-[11px] uppercase text-muted" style={{ width: 220 }}>Tarefa</div>
            <div className="relative" style={{ width: total * dw }}>
              {months.map((m) => <div key={m.label + m.left} className="absolute top-0 text-xs font-medium capitalize px-2 py-1 border-l border-line truncate" style={{ left: m.left, width: m.w }}>{m.label}</div>)}
              <div className="absolute bottom-0 left-0 right-0 h-6 flex">
                {days.map((d, i) => { const show = zoom === 'dia' || (zoom === 'semana' && d.getDay() === 1); return show ? <div key={i} className={cn('absolute text-[10px] text-muted border-l border-line/60 pl-0.5', ymd(d) === todayStr() && 'text-brand font-bold')} style={{ left: i * dw }}>{d.getDate()}</div> : null })}
              </div>
            </div>
          </div>
          {/* corpo */}
          <div className="flex">
            <div className="sticky left-0 z-10 bg-surface border-r border-line shrink-0" style={{ width: 220 }}>
              {dated.map((t) => <button key={t.id} onClick={() => ui.openTask(t.id)} style={{ height: ROW }} className={cn('w-full flex items-center gap-2 px-3 border-b border-line/60 text-left text-sm hover:bg-hover', ws.isDone(t) && 'text-muted line-through')}><span className="truncate">{t.title}</span></button>)}
            </div>
            <div className="relative" style={{ width: total * dw, height: dated.length * ROW }}>
              {zoom !== 'mês' && days.map((d, i) => (d.getDay() === 0 || d.getDay() === 6) && zoom === 'dia' ? <div key={i} className="absolute top-0 bottom-0 bg-surface2/50" style={{ left: i * dw, width: dw }} /> : null)}
              {dated.map((t, i) => <div key={t.id} className="absolute left-0 right-0 border-b border-line/50" style={{ top: i * ROW, height: ROW }} />)}
              <div className="absolute top-0 bottom-0 w-px bg-red-500/70 z-[5]" style={{ left: X(new Date()) + dw / 2 }} />
              <svg className="absolute inset-0 pointer-events-none z-[6]" width={total * dw} height={dated.length * ROW}>
                {dated.flatMap((t) => (ws.blockedBy.get(t.id) ?? []).map((bid) => {
                  const b = ws.taskById.get(bid); if (!b || !rowY.has(b.id)) return null
                  const bb = bar(b), tb = bar(t); const x1 = bb.left + bb.width, y1 = rowY.get(b.id)! + ROW / 2, x2 = tb.left, y2 = rowY.get(t.id)! + ROW / 2
                  return <path key={t.id + bid} d={`M${x1} ${y1} H${Math.max(x1 + 8, x2 - 8)} V${y2} H${x2}`} fill="none" stroke="var(--muted)" strokeWidth="1.3" markerEnd="url(#arr)" />
                }))}
                <defs><marker id="arr" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6z" fill="var(--muted)" /></marker></defs>
              </svg>
              {dated.map((t, i) => {
                const { left, width } = bar(t); const c = ws.statusById.get(t.status_id ?? '')?.color ?? '#6366f1'
                const start = (mode: 'move' | 'left' | 'right') => (e: React.PointerEvent) => { e.stopPropagation(); if (!ws.canWrite) return ui.openTask(t.id); const { s, e: en } = span(t); setDrag({ id: t.id, mode, x0: e.clientX, s, e: en, d: 0, moved: false }) }
                return (
                  <div key={t.id} onPointerDown={start('move')} className="absolute rounded-md flex items-center text-[11px] text-white font-medium shadow-sm z-[7] cursor-grab active:cursor-grabbing"
                    style={{ left, width, top: i * ROW + 7, height: ROW - 14, background: c, opacity: ws.isDone(t) ? 0.5 : 1, touchAction: 'none' }}>
                    {ws.canWrite && <span onPointerDown={start('left')} className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize" />}
                    <span className="truncate px-2">{width > 70 ? t.title : ''}</span>
                    {ws.canWrite && <span onPointerDown={start('right')} className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize" />}
                  </div>)
              })}
            </div>
          </div>
          {undated.length > 0 && (
            <div className="sticky left-0 p-4 max-w-xl"><p className="text-xs uppercase text-muted mb-2">Sem datas ({undated.length})</p>
              <div className="flex flex-wrap gap-1.5">{undated.slice(0, 30).map((t) => <button key={t.id} onClick={() => ui.openTask(t.id)} className="rounded-md border border-line px-2 py-1 text-xs hover:bg-hover">{t.title}</button>)}</div></div>)}
        </div>
      </div>
    </div>
  )
}
