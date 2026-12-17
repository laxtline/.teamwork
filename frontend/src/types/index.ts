export interface User {
  id: string
  email: string
  full_name: string
  avatar_url: string | null
  bio?: string | null
  theme?: 'light' | 'dark' | 'system'
  role: string
  is_active: boolean
  email_verified: boolean
  created_at: string
}

export interface Team {
  id: string
  name: string
  slug: string
  description: string | null
  owner_id: string
  created_at: string
  updated_at: string
  /** Present on the teams returned by /auth/me. */
  role?: string
  members?: TeamMember[]
  projects?: Project[]
}

export interface TeamMember {
  id: string
  team_id: string
  user_id: string
  user_email: string
  user_full_name: string
  user_avatar_url: string | null
  role: string
  joined_at: string
}

export interface Project {
  id: string
  team_id: string
  name: string
  description: string | null
  key_prefix: string
  created_at: string
  updated_at: string
  task_count?: number
  task_counts?: Record<string, number>
  tasks?: Task[]
}

export interface Task {
  team_id?: string
  id: string
  project_id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  assignee_id: string | null
  reporter_id: string | null
  story_points: number | null
  position: number
  due_date: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
  assignee?: User | null
  reporter?: User | null
  comments?: Comment[]
  activities?: Activity[]
  ai_priority?: AIPriority | null
}

export interface ProjectMember {
  user_id: string
  user_full_name: string
  user_email: string
  user_avatar_url: string | null
  role: TeamRole
}

export interface Comment {
  id: string
  task_id: string
  user_id: string
  user: User
  content: string
  created_at: string
  updated_at: string
}

export interface Activity {
  id: string
  task_id: string
  user_id: string
  user: User
  action: string
  old_value: Record<string, any> | null
  new_value: Record<string, any> | null
  created_at: string
}

export interface AIPriority {
  score: number
  reasoning: string
  suggested_action: 'Do now' | 'Schedule this week' | 'Delegate' | 'Defer'
}

export interface StandupSummary {
  summary: string
  priorities: string[]
}

export interface NotificationPreferences {
  user_id: string
  email_enabled: boolean
  push_enabled: boolean
  task_assigned: boolean
  task_updated: boolean
  comments: boolean
  mentions: boolean
  weekly_digest: boolean
}

export interface WebSocketEvent {
  event: string
  data: any
}

export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'review' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TeamRole = 'owner' | 'admin' | 'member' | 'viewer'