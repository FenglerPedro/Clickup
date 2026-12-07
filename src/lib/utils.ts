import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday, parseISO, differenceInCalendarDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export const cn = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

export const PALETTE = ['#7c3aed', '#5b5bf0', '#2563eb', '#0891b2', '#059669', '#65a30d', '#d97706', '#ea580c', '#dc2626', '#db2777', '#64748b', '#9ca3af']

export const PRIORITIES = [
  { v: 0, label: 'Sem prioridade', color: '#9ca3af' },
  { v: 1, label: 'Baixa', color: '#60a5fa' },
  { v: 2, label: 'Normal', color: '#34d399' },
  { v: 3, label: 'Alta', color: '#fbbf24' },
  { v: 4, label: 'Urgente', color: '#ef4444' },
]
export const prio = (v: number) => PRIORITIES[v] ?? PRIORITIES[0]

export const RECURRENCES = [
  { v: '', label: 'Não repete' },
  { v: 'daily', label: 'Todo dia' },
  { v: 'weekly', label: 'Toda semana' },
  { v: 'biweekly', label: 'A cada 2 semanas' },
  { v: 'monthly', label: 'Todo mês' },
  { v: 'yearly', label: 'Todo ano' },
]

export const ROLE_LABEL: Record<string, string> = { owner: 'Dono', admin: 'Admin', member: 'Membro', guest: 'Convidado' }

export const initials = (name: string) => (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join('') || '?'

export const toDate = (s: string | null | undefined) => (s ? parseISO(s.length === 10 ? s + 'T00:00:00' : s) : null)
export const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
export const todayStr = () => ymd(new Date())

export function fmtDate(s: string | null | undefined, withYear = false) {
  const d = toDate(s)
  if (!d) return ''
  if (isToday(d)) return 'Hoje'
  if (isTomorrow(d)) return 'Amanhã'
  if (isYesterday(d)) return 'Ontem'
  return format(d, withYear || d.getFullYear() !== new Date().getFullYear() ? "d 'de' MMM yyyy" : "d 'de' MMM", { locale: ptBR })
}
export const fmtDateTime = (s: string) => format(parseISO(s), "d MMM yyyy 'às' HH:mm", { locale: ptBR })
export const fmtAgo = (s: string) => formatDistanceToNowStrict(parseISO(s), { locale: ptBR, addSuffix: true })
export const isOverdue = (due: string | null, done: boolean) => !!due && !done && differenceInCalendarDays(toDate(due)!, new Date()) < 0

export function fmtDuration(sec: number, short = false) {
  sec = Math.max(0, Math.round(sec))
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60
  if (short) return h ? `${h}h ${String(m).padStart(2, '0')}m` : m ? `${m}m` : `${s}s`
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
export function fmtMinutes(min: number | null) {
  if (!min) return ''
  const h = Math.floor(min / 60), m = min % 60
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`
}
// "1h 30m", "90", "1.5h", "45m" -> minutos
export function parseEstimate(s: string): number | null {
  s = s.trim().toLowerCase()
  if (!s) return null
  let m = s.match(/^(\d+(?:[.,]\d+)?)\s*h(?:\s*(\d+)\s*m?)?$/)
  if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 60 + (m[2] ? parseInt(m[2]) : 0))
  m = s.match(/^(\d+)\s*m(?:in)?$/)
  if (m) return parseInt(m[1])
  m = s.match(/^\d+$/)
  if (m) return parseInt(s)
  return null
}

export const fmtMoney = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function downloadFile(name: string, content: string, mime = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content], { type: mime + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const csvCell = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`

export function between(prev: number | undefined, next: number | undefined) {
  if (prev === undefined && next === undefined) return Date.now() / 1000
  if (prev === undefined) return next! - 1
  if (next === undefined) return prev + 1
  return (prev + next) / 2
}
