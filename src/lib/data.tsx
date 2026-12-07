import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import { useAuth } from './auth'
import { toast } from '../components/ui'
import type * as T from './types'

const ORDER: Record<string, string[]> = {
  workspace_members: ['user_id'], spaces: ['position', 'id'], folders: ['position', 'id'], lists: ['position', 'id'],
  statuses: ['position', 'id'], tasks: ['created_at', 'id'], task_assignees: ['task_id', 'user_id'], tags: ['name'],
  task_tags: ['task_id', 'tag_id'], custom_fields: ['position', 'id'], task_field_values: ['task_id', 'field_id'],
  task_dependencies: ['task_id', 'depends_on_id'], time_entries: ['started_at', 'id'], docs: ['created_at', 'id'],
  goals: ['created_at', 'id'], goal_targets: ['created_at', 'id'], automations: ['created_at', 'id'],
  checklists: ['id'], checklist_items: ['id'],
}
const DOC_COLS = 'id,workspace_id,space_id,parent_id,title,icon,created_by,created_at,updated_at'

async function fetchAll<X>(table: string, wsId: string, select = '*'): Promise<X[]> {
  const out: X[] = []
  const size = 1000
  for (let from = 0; ; from += size) {
    let q: any = supabase.from(table).select(select).eq('workspace_id', wsId)
    for (const c of ORDER[table] ?? ['id']) q = q.order(c)
    const { data, error } = await q.range(from, from + size - 1)
    if (error) throw error
    out.push(...(data as X[]))
    if (!data || data.length < size) break
  }
  return out
}

export function useWorkspaces() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['workspaces', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('workspaces').select('*').order('created_at')
      if (error) throw error
      return data as T.Workspace[]
    },
  })
}

type Tbl = keyof typeof ORDER | 'notifications' | 'comments' | 'activity' | 'task_attachments' | 'workspaces'

export interface WsCtx {
  wsId: string; ws?: T.Workspace; me: T.Profile; role: T.Role; canWrite: boolean; isAdmin: boolean; loading: boolean
  members: T.Member[]; people: T.Profile[]; profiles: Map<string, T.Profile>
  spaces: T.Space[]; folders: T.Folder[]; lists: T.List[]; statuses: T.Status[]; tasks: T.Task[]
  tags: T.Tag[]; fields: T.CustomField[]; docs: T.Doc[]; goals: T.Goal[]; targets: T.GoalTarget[]; automations: T.Automation[]
  timeEntries: T.TimeEntry[]; checklists: T.Checklist[]; checklistItems: T.ChecklistItem[]
  statusById: Map<string, T.Status>; listById: Map<string, T.List>; spaceById: Map<string, T.Space>; folderById: Map<string, T.Folder>
  taskById: Map<string, T.Task>; assigneesOf: Map<string, string[]>; tagsOf: Map<string, string[]>; subtasksOf: Map<string, T.Task[]>
  statusesOfSpace: Map<string, T.Status[]>; valuesOf: Map<string, Map<string, any>>; blockedBy: Map<string, string[]>; blocking: Map<string, string[]>
  checkProgress: Map<string, { done: number; total: number }>; timeByTask: Map<string, number>; tagById: Map<string, T.Tag>
  running?: T.TimeEntry
  isDone: (t: T.Task) => boolean
  statusesForTask: (t: T.Task) => T.Status[]
  invalidate: (...tables: Tbl[]) => void
  db: {
    insert: (table: string, row: any, opts?: { quiet?: boolean }) => Promise<any[]>
    update: (table: string, match: Record<string, any>, patch: any) => Promise<void>
    remove: (table: string, match: Record<string, any>) => Promise<void>
    upsert: (table: string, row: any, onConflict: string) => Promise<void>
  }
  addTask: (list_id: string, title: string, extra?: Partial<T.Task>) => Promise<T.Task | null>
  updateTask: (id: string, patch: Partial<T.Task>) => Promise<void>
  deleteTask: (id: string) => Promise<void>
  setAssignees: (taskId: string, ids: string[]) => Promise<void>
  setTags: (taskId: string, ids: string[]) => Promise<void>
  setFieldValue: (taskId: string, fieldId: string, value: any) => Promise<void>
  startTimer: (taskId: string) => Promise<void>
  stopTimer: () => Promise<void>
  uploadAttachment: (taskId: string, file: File) => Promise<void>
  exportAll: () => Promise<any>
}

const Ctx = createContext<WsCtx>(null as any)
export const useWs = () => useContext(Ctx)

export function WorkspaceProvider({ wsId, children }: { wsId: string; children: ReactNode }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const me = user!
  const key = (t: string) => ['t', wsId, t]

  const tbl = <X,>(t: string, select?: string) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useQuery({ queryKey: key(t), queryFn: () => fetchAll<X>(t, wsId, select), staleTime: 30_000 })

  const wsQ = useQuery({ queryKey: ['t', wsId, 'workspaces'], queryFn: async () => (await supabase.from('workspaces').select('*').eq('id', wsId).single()).data as T.Workspace })
  const membersQ = tbl<T.Member>('workspace_members')
  const profQ = useQuery({
    queryKey: ['t', wsId, 'profiles'],
    queryFn: async () => { const { data, error } = await supabase.from('profiles').select('*'); if (error) throw error; return data as T.Profile[] },
    staleTime: 30_000,
  })
  const spacesQ = tbl<T.Space>('spaces'); const foldersQ = tbl<T.Folder>('folders'); const listsQ = tbl<T.List>('lists')
  const statusesQ = tbl<T.Status>('statuses'); const tasksQ = tbl<T.Task>('tasks'); const assQ = tbl<T.Assignee>('task_assignees')
  const tagsQ = tbl<T.Tag>('tags'); const ttQ = tbl<T.TaskTag>('task_tags'); const fieldsQ = tbl<T.CustomField>('custom_fields')
  const fvQ = tbl<T.FieldValue>('task_field_values'); const depQ = tbl<T.Dependency>('task_dependencies')
  const timeQ = tbl<T.TimeEntry>('time_entries'); const docsQ = tbl<T.Doc>('docs', DOC_COLS)
  const goalsQ = tbl<T.Goal>('goals'); const targetsQ = tbl<T.GoalTarget>('goal_targets'); const autoQ = tbl<T.Automation>('automations')
  const clQ = tbl<T.Checklist>('checklists'); const ciQ = tbl<T.ChecklistItem>('checklist_items')

  // realtime: invalida a tabela alterada (com debounce)
  const pending = useRef(new Set<string>())
  const timer = useRef<any>(null)
  useEffect(() => {
    const flush = (t: string) => {
      pending.current.add(t)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        pending.current.forEach((x) => qc.invalidateQueries({ queryKey: ['t', wsId, x] }))
        pending.current.clear()
      }, 250)
    }
    const tables = Object.keys(ORDER).concat(['comments', 'activity', 'task_attachments', 'notifications'])
    let ch = supabase.channel('ws-' + wsId)
    for (const t of tables) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `workspace_id=eq.${wsId}` }, () => flush(t))
    ch.subscribe()
    return () => { clearTimeout(timer.current); supabase.removeChannel(ch) }
  }, [wsId, qc])

  const members = membersQ.data ?? []
  const tasks = tasksQ.data ?? []
  const statuses = statusesQ.data ?? []
  const lists = listsQ.data ?? []

  const derived = useMemo(() => {
    const profiles = new Map((profQ.data ?? []).map((p) => [p.id, p]))
    const people = members.map((m) => profiles.get(m.user_id)).filter(Boolean) as T.Profile[]
    const group = <X,>(arr: X[], k: (x: X) => string, v: (x: X) => any) => {
      const m = new Map<string, any[]>(); for (const x of arr) { const kk = k(x); (m.get(kk) ?? m.set(kk, []).get(kk)!).push(v(x)) } return m
    }
    const statusesOfSpace = group(statuses, (s) => s.space_id, (s) => s) as Map<string, T.Status[]>
    const subtasksOf = new Map<string, T.Task[]>()
    for (const t of tasks) if (t.parent_id) (subtasksOf.get(t.parent_id) ?? subtasksOf.set(t.parent_id, []).get(t.parent_id)!).push(t)
    const valuesOf = new Map<string, Map<string, any>>()
    for (const v of fvQ.data ?? []) (valuesOf.get(v.task_id) ?? valuesOf.set(v.task_id, new Map()).get(v.task_id)!).set(v.field_id, v.value)
    const itemsByList = group(ciQ.data ?? [], (i) => i.checklist_id, (i) => i) as Map<string, T.ChecklistItem[]>
    const checkProgress = new Map<string, { done: number; total: number }>()
    for (const c of clQ.data ?? []) {
      const its = itemsByList.get(c.id) ?? []
      const cur = checkProgress.get(c.task_id) ?? { done: 0, total: 0 }
      cur.total += its.length; cur.done += its.filter((i) => i.done).length
      checkProgress.set(c.task_id, cur)
    }
    const timeByTask = new Map<string, number>()
    for (const e of timeQ.data ?? []) if (e.ended_at) timeByTask.set(e.task_id, (timeByTask.get(e.task_id) ?? 0) + e.seconds)
    return {
      profiles, people, statusesOfSpace, subtasksOf, valuesOf, checkProgress, timeByTask,
      statusById: new Map(statuses.map((s) => [s.id, s])),
      listById: new Map(lists.map((l) => [l.id, l])),
      spaceById: new Map((spacesQ.data ?? []).map((s) => [s.id, s])),
      folderById: new Map((foldersQ.data ?? []).map((f) => [f.id, f])),
      taskById: new Map(tasks.map((t) => [t.id, t])),
      tagById: new Map((tagsQ.data ?? []).map((t) => [t.id, t])),
      assigneesOf: group(assQ.data ?? [], (a) => a.task_id, (a) => a.user_id) as Map<string, string[]>,
      tagsOf: group(ttQ.data ?? [], (a) => a.task_id, (a) => a.tag_id) as Map<string, string[]>,
      blockedBy: group(depQ.data ?? [], (d) => d.task_id, (d) => d.depends_on_id) as Map<string, string[]>,
      blocking: group(depQ.data ?? [], (d) => d.depends_on_id, (d) => d.task_id) as Map<string, string[]>,
    }
  }, [profQ.data, members, statuses, tasks, lists, spacesQ.data, foldersQ.data, tagsQ.data, assQ.data, ttQ.data, depQ.data, fvQ.data, ciQ.data, clQ.data, timeQ.data])

  const role = (members.find((m) => m.user_id === me.id)?.role ?? 'guest') as T.Role
  const canWrite = role !== 'guest'
  const isAdmin = role === 'owner' || role === 'admin'
  const running = (timeQ.data ?? []).find((e) => e.user_id === me.id && !e.ended_at)

  const invalidate = (...t: Tbl[]) => t.forEach((x) => qc.invalidateQueries({ queryKey: ['t', wsId, x] }))
  const fail = (e: any) => { toast(e?.message ?? 'Erro inesperado', 'error') }

  const db: WsCtx['db'] = {
    insert: async (table, row, opts) => {
      const { data, error } = await supabase.from(table).insert(row).select()
      if (error) { if (!opts?.quiet) fail(error); throw error }
      invalidate(table as Tbl); return data ?? []
    },
    update: async (table, match, patch) => {
      let q: any = supabase.from(table).update(patch)
      for (const [k, v] of Object.entries(match)) q = q.eq(k, v)
      const { error } = await q
      if (error) { fail(error); throw error }
      invalidate(table as Tbl)
    },
    remove: async (table, match) => {
      let q: any = supabase.from(table).delete()
      for (const [k, v] of Object.entries(match)) q = q.eq(k, v)
      const { error } = await q
      if (error) { fail(error); throw error }
      invalidate(table as Tbl)
    },
    upsert: async (table, row, onConflict) => {
      const { error } = await supabase.from(table).upsert(row, { onConflict })
      if (error) { fail(error); throw error }
      invalidate(table as Tbl)
    },
  }

  const statusesForTask = (t: T.Task) => {
    const l = derived.listById.get(t.list_id)
    return l ? derived.statusesOfSpace.get(l.space_id) ?? [] : []
  }
  const isDone = (t: T.Task) => { const s = t.status_id ? derived.statusById.get(t.status_id) : undefined; return s?.type === 'done' || s?.type === 'closed' }

  const addTask: WsCtx['addTask'] = async (list_id, title, extra = {}) => {
    const { data, error } = await supabase.from('tasks').insert({ list_id, title, ...extra }).select().single()
    if (error) { fail(error); return null }
    invalidate('tasks', 'task_assignees', 'task_tags'); return data as T.Task
  }
  const updateTask: WsCtx['updateTask'] = async (id, patch) => {
    qc.setQueryData<T.Task[]>(key('tasks'), (old) => old?.map((t) => (t.id === id ? { ...t, ...patch } : t)))
    const { error } = await supabase.from('tasks').update(patch).eq('id', id)
    if (error) fail(error)
    invalidate('tasks', 'task_assignees', 'task_tags', 'activity')
  }
  const deleteTask: WsCtx['deleteTask'] = async (id) => {
    qc.setQueryData<T.Task[]>(key('tasks'), (old) => old?.filter((t) => t.id !== id && t.parent_id !== id))
    const { error } = await supabase.from('tasks').delete().eq('id', id)
    if (error) fail(error)
    invalidate('tasks')
  }
  const setAssignees: WsCtx['setAssignees'] = async (taskId, ids) => {
    const cur = derived.assigneesOf.get(taskId) ?? []
    const add = ids.filter((x) => !cur.includes(x)), del = cur.filter((x) => !ids.includes(x))
    qc.setQueryData<T.Assignee[]>(key('task_assignees'), (old) => [...(old ?? []).filter((a) => !(a.task_id === taskId && del.includes(a.user_id))), ...add.map((u) => ({ task_id: taskId, user_id: u, workspace_id: wsId }))])
    if (add.length) { const { error } = await supabase.from('task_assignees').insert(add.map((u) => ({ task_id: taskId, user_id: u }))); if (error) fail(error) }
    if (del.length) { const { error } = await supabase.from('task_assignees').delete().eq('task_id', taskId).in('user_id', del); if (error) fail(error) }
    invalidate('task_assignees', 'activity')
  }
  const setTags: WsCtx['setTags'] = async (taskId, ids) => {
    const cur = derived.tagsOf.get(taskId) ?? []
    const add = ids.filter((x) => !cur.includes(x)), del = cur.filter((x) => !ids.includes(x))
    qc.setQueryData<T.TaskTag[]>(key('task_tags'), (old) => [...(old ?? []).filter((a) => !(a.task_id === taskId && del.includes(a.tag_id))), ...add.map((u) => ({ task_id: taskId, tag_id: u, workspace_id: wsId }))])
    if (add.length) { const { error } = await supabase.from('task_tags').insert(add.map((u) => ({ task_id: taskId, tag_id: u }))); if (error) fail(error) }
    if (del.length) { const { error } = await supabase.from('task_tags').delete().eq('task_id', taskId).in('tag_id', del); if (error) fail(error) }
    invalidate('task_tags')
  }
  const setFieldValue: WsCtx['setFieldValue'] = async (taskId, fieldId, value) => {
    qc.setQueryData<T.FieldValue[]>(key('task_field_values'), (old) => {
      const o = old ?? []
      return o.some((v) => v.task_id === taskId && v.field_id === fieldId)
        ? o.map((v) => (v.task_id === taskId && v.field_id === fieldId ? { ...v, value } : v))
        : [...o, { task_id: taskId, field_id: fieldId, workspace_id: wsId, value }]
    })
    const { error } = await supabase.from('task_field_values').upsert({ task_id: taskId, field_id: fieldId, value }, { onConflict: 'task_id,field_id' })
    if (error) fail(error)
    invalidate('task_field_values')
  }
  const startTimer: WsCtx['startTimer'] = async (taskId) => {
    const { error } = await supabase.from('time_entries').insert({ task_id: taskId })
    if (error) fail(error)
    invalidate('time_entries')
  }
  const stopTimer: WsCtx['stopTimer'] = async () => {
    if (!running) return
    const seconds = Math.max(1, Math.round((Date.now() - new Date(running.started_at).getTime()) / 1000))
    const { error } = await supabase.from('time_entries').update({ ended_at: new Date().toISOString(), seconds }).eq('id', running.id)
    if (error) fail(error)
    invalidate('time_entries')
  }
  const uploadAttachment: WsCtx['uploadAttachment'] = async (taskId, file) => {
    const safe = file.name.replace(/[^\w.\-]+/g, '_')
    const path = `${wsId}/${taskId}/${crypto.randomUUID()}-${safe}`
    const up = await supabase.storage.from('attachments').upload(path, file, { contentType: file.type || undefined })
    if (up.error) { fail(up.error); return }
    const { error } = await supabase.from('task_attachments').insert({ task_id: taskId, name: file.name, path, size: file.size, mime: file.type })
    if (error) fail(error)
    invalidate('task_attachments')
  }
  const exportAll = async () => {
    const out: Record<string, any> = { exported_at: new Date().toISOString(), workspace: wsQ.data }
    for (const t of Object.keys(ORDER)) out[t] = await fetchAll<any>(t, wsId, t === 'docs' ? '*' : '*')
    for (const t of ['comments', 'task_attachments']) out[t] = await fetchAll<any>(t, wsId)
    return out
  }

  const value: WsCtx = {
    wsId, ws: wsQ.data, me, role, canWrite, isAdmin,
    loading: [wsQ, membersQ, spacesQ, listsQ, statusesQ, tasksQ].some((q) => q.isLoading),
    members, spaces: spacesQ.data ?? [], folders: foldersQ.data ?? [], lists, statuses, tasks,
    tags: tagsQ.data ?? [], fields: fieldsQ.data ?? [], docs: docsQ.data ?? [], goals: goalsQ.data ?? [], targets: targetsQ.data ?? [],
    automations: autoQ.data ?? [], timeEntries: timeQ.data ?? [], checklists: clQ.data ?? [], checklistItems: ciQ.data ?? [],
    ...derived, running, isDone, statusesForTask, invalidate, db,
    addTask, updateTask, deleteTask, setAssignees, setTags, setFieldValue, startTimer, stopTimer, uploadAttachment, exportAll,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
