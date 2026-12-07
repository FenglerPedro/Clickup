import { Bell, Check, Trash2, AlertTriangle, CalendarClock } from 'lucide-react'
import { useWs } from '../lib/data'
import { useUi } from '../lib/ui'
import { useNotifications } from '../lib/hooks'
import { supabase } from '../lib/supabase'
import { Button, Empty, IconBtn } from '../components/ui'
import { cn, fmtAgo, todayStr } from '../lib/utils'
import { TaskRow } from '../views/common'

export default function Inbox() {
  const ws = useWs(); const ui = useUi(); const q = useNotifications()
  const list = q.data ?? []; const unread = list.filter((n) => !n.read)
  const refresh = () => ws.invalidate('notifications')
  const markAll = async () => { await supabase.from('notifications').update({ read: true }).eq('user_id', ws.me.id).eq('workspace_id', ws.wsId).eq('read', false); refresh() }
  const today = todayStr()
  const mine = ws.tasks.filter((t) => !t.archived && !ws.isDone(t) && (ws.assigneesOf.get(t.id) ?? []).includes(ws.me.id))
  const over = mine.filter((t) => t.due_date && t.due_date < today); const due = mine.filter((t) => t.due_date === today)
  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 pb-28 space-y-6">
      <div className="flex items-center"><h1 className="text-2xl font-bold flex-1">Caixa de entrada</h1>
        {unread.length > 0 && <Button variant="outline" size="sm" onClick={markAll}><Check size={13} />Marcar tudo como lido</Button>}</div>
      {(over.length > 0 || due.length > 0) && (
        <div className="rounded-xl border border-line bg-surface overflow-hidden">
          {over.length > 0 && <><div className="px-3 py-2 text-sm font-semibold text-red-500 flex items-center gap-2 border-b border-line"><AlertTriangle size={14} />Atrasadas ({over.length})</div>{over.map((t) => <TaskRow key={t.id} t={t} showList />)}</>}
          {due.length > 0 && <><div className="px-3 py-2 text-sm font-semibold flex items-center gap-2 border-b border-line"><CalendarClock size={14} />Vencem hoje ({due.length})</div>{due.map((t) => <TaskRow key={t.id} t={t} showList />)}</>}
        </div>)}
      <div className="rounded-xl border border-line bg-surface overflow-hidden">
        {list.map((n) => (
          <div key={n.id} className={cn('flex items-start gap-3 px-4 py-3 border-b border-line/70 hover:bg-hover/60', !n.read && 'bg-brand-soft/40')}>
            <button className="flex-1 text-left" onClick={async () => { if (!n.read) { await supabase.from('notifications').update({ read: true }).eq('id', n.id); refresh() } if (n.task_id) ui.openTask(n.task_id) }}>
              <div className={cn('text-sm', !n.read && 'font-medium')}>{n.body}</div><div className="text-xs text-muted mt-0.5">{fmtAgo(n.created_at)}</div></button>
            {!n.read && <span className="size-2 rounded-full bg-brand mt-1.5" />}
            <IconBtn title="Remover" onClick={async () => { await supabase.from('notifications').delete().eq('id', n.id); refresh() }}><Trash2 size={14} /></IconBtn>
          </div>))}
        {!list.length && <Empty icon={<Bell size={34} />} title="Sem notificações">Você será avisado quando for atribuído a uma tarefa ou receber comentários.</Empty>}
      </div>
    </div>
  )
}
