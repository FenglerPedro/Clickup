export type Role = 'owner' | 'admin' | 'member' | 'guest'
export type StatusType = 'open' | 'active' | 'done' | 'closed'

export interface Profile { id: string; email: string; name: string; color: string }
export interface Workspace { id: string; name: string; owner_id: string }
export interface Member { workspace_id: string; user_id: string; role: Role }
export interface Invite { id: string; workspace_id: string; email: string; role: Role }
export interface Space { id: string; workspace_id: string; name: string; color: string; icon: string | null; position: number; archived: boolean }
export interface Folder { id: string; workspace_id: string; space_id: string; name: string; position: number }
export interface List { id: string; workspace_id: string; space_id: string; folder_id: string | null; name: string; color: string | null; description: string; position: number; archived: boolean }
export interface Status { id: string; workspace_id: string; space_id: string; name: string; color: string; type: StatusType; position: number }
export interface Task {
  id: string; num: number; workspace_id: string; list_id: string; parent_id: string | null
  title: string; description: string; status_id: string | null; priority: number
  start_date: string | null; due_date: string | null; time_estimate: number | null; points: number | null
  recurrence: string | null; created_by: string | null; position: number
  completed_at: string | null; archived: boolean; created_at: string; updated_at: string
}
export interface Assignee { task_id: string; user_id: string; workspace_id: string }
export interface Tag { id: string; workspace_id: string; name: string; color: string }
export interface TaskTag { task_id: string; tag_id: string; workspace_id: string }
export interface Comment { id: string; task_id: string; user_id: string; body: string; created_at: string; edited_at: string | null }
export interface Checklist { id: string; task_id: string; title: string; position: number; workspace_id: string }
export interface ChecklistItem { id: string; checklist_id: string; text: string; done: boolean; position: number; workspace_id: string }
export interface TimeEntry { id: string; workspace_id: string; task_id: string; user_id: string; started_at: string; ended_at: string | null; seconds: number; note: string; billable: boolean }
export interface Dependency { task_id: string; depends_on_id: string; workspace_id: string }
export type FieldType = 'text' | 'number' | 'money' | 'date' | 'select' | 'checkbox' | 'url' | 'email' | 'phone'
export interface CustomField { id: string; workspace_id: string; name: string; type: FieldType; options: { id: string; label: string; color?: string }[]; position: number }
export interface FieldValue { task_id: string; field_id: string; workspace_id: string; value: any }
export interface Attachment { id: string; task_id: string; user_id: string | null; name: string; path: string; size: number | null; mime: string | null; created_at: string }
export interface Doc { id: string; workspace_id: string; space_id: string | null; parent_id: string | null; title: string; icon: string | null; content?: string; created_by: string | null; created_at: string; updated_at: string }
export interface Goal { id: string; workspace_id: string; name: string; description: string; color: string; due_date: string | null; owner_id: string | null }
export interface GoalTarget { id: string; workspace_id: string; goal_id: string; name: string; kind: 'number' | 'currency' | 'boolean' | 'list'; start_value: number; current_value: number; target_value: number; list_id: string | null }
export interface Automation { id: string; workspace_id: string; list_id: string | null; name: string; trigger_type: 'status_changed' | 'task_created'; trigger_config: any; action_type: 'set_priority' | 'set_status' | 'assign' | 'add_tag' | 'set_due_in_days'; action_config: any; enabled: boolean }
export interface ActivityRow { id: string; task_id: string | null; user_id: string | null; action: string; detail: any; created_at: string }
export interface Notification { id: string; user_id: string; workspace_id: string; task_id: string | null; type: string; body: string; read: boolean; created_at: string }
