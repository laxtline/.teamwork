import axios, { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { getSession } from 'next-auth/react'
import type {
  AIPriority,
  Comment,
  NotificationPreferences,
  Project,
  StandupSummary,
  Task,
  Team,
  TeamMember,
  User,
} from '@/types'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'
const API_ORIGIN = API_URL.replace(/\/+$/, '')

export const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
  withCredentials: true,
  timeout: 15_000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// The hosted API sleeps on the free tier, so wake it before submitting a password.
export async function pingApi(timeoutMs = 4_000): Promise<boolean> {
  try {
    const response = await fetch(`${API_ORIGIN}/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    })
    return response.ok
  } catch {
    return false
  }
}

export async function waitForApiReady({
  onWaiting,
  onReady,
  maxWaitMs = 90_000,
}: {
  onWaiting?: () => void
  onReady?: () => void
  maxWaitMs?: number
} = {}): Promise<boolean> {
  if (await pingApi(3_500)) return true

  onWaiting?.()
  const deadline = Date.now() + maxWaitMs
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 2_500))
    if (await pingApi()) {
      onReady?.()
      return true
    }
  }
  return false
}

// Cache the token briefly to avoid a session lookup on every API call.
let tokenCache: { value: string | null; at: number } = {
  value: null,
  at: 0,
}

export function clearTokenCache() {
  tokenCache = { value: null, at: 0 }
}

// Let API calls that get a 401 together wait on one refresh request.
let refreshInFlight: Promise<string | null> | null = null

async function refreshAccessToken(previousToken?: string): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      clearTokenCache()
      const session = await getSession().catch(() => null)
      const accessToken = session?.accessToken ?? null

      tokenCache = {
        value: accessToken,
        at: Date.now(),
      }

      // Retrying with the same token would send the same rejected credentials.
      if (!accessToken || accessToken === previousToken) return null
      return accessToken
    })().finally(() => {
      refreshInFlight = null
    })
  }

  return refreshInFlight
}

api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    if (!config.headers.Authorization) {
      if (Date.now() - tokenCache.at > 5000) {
        const session = await getSession().catch(() => null)
        tokenCache = {
          value: session?.accessToken ?? null,
          at: Date.now(),
        }
      }
      if (tokenCache.value) {
        config.headers.Authorization = `Bearer ${tokenCache.value}`
      }
    }
    return config
  },
  (error) => Promise.reject(error)
)

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean }

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      // Skip token refresh when signing out.
      const headers = originalRequest.headers as any
      const skipRefresh =
        headers?.get?.('x-skip-auth-refresh') ||
        headers?.['x-skip-auth-refresh'] ||
        headers?.['X-Skip-Auth-Refresh']
      if (skipRefresh) {
        return Promise.reject(error)
      }
      originalRequest._retry = true

      const previous = headers?.Authorization ?? headers?.get?.('Authorization')
      const previousToken =
        typeof previous === 'string' ? previous.replace(/^Bearer\s+/i, '') : undefined

      const accessToken = await refreshAccessToken(previousToken)
      if (accessToken) {
        originalRequest.headers.Authorization = `Bearer ${accessToken}`
        return api(originalRequest)
      }

      // Check the session before redirecting because a refresh failure can be temporary.
      const session = await getSession().catch(() => null)
      if (
        !session &&
        typeof window !== 'undefined' &&
        !window.location.pathname.startsWith('/login') &&
        !window.location.pathname.startsWith('/register')
      ) {
        window.location.href = '/login'
      }
    }

    return Promise.reject(error)
  }
)

const payload = <T>(request: Promise<AxiosResponse<T>>): Promise<T> =>
  request.then((response) => response.data)

export interface TokenPair {
  access_token: string
  refresh_token: string
  token_type: string
}

export interface CurrentUserResponse {
  user: User
  teams: Team[]
  oauth_providers: string[]
}

export const authApi = {
  register: (data: { email: string; password: string; full_name: string }) =>
    payload<TokenPair>(api.post('/auth/register', data)),
  login: (data: { email: string; password: string }) =>
    payload<TokenPair>(api.post('/auth/login', data)),
  logout: () =>
    payload<{ message: string }>(
      api.post('/auth/logout', {}, { headers: { 'X-Skip-Auth-Refresh': 'true' } })
    ),
  me: () => payload<CurrentUserResponse>(api.get('/auth/me')),
  refresh: () => payload<TokenPair>(api.post('/auth/refresh')),
  updateProfile: (data: { full_name?: string; avatar_url?: string; bio?: string; theme?: string }) =>
    payload<User>(api.patch('/auth/me', data)),
  changePassword: (data: { current_password: string; new_password: string }) =>
    payload<{ message: string }>(api.post('/auth/change-password', data)),
  forgotPassword: (data: { email: string }) =>
    payload<{ message: string }>(api.post('/auth/forgot-password', data)),
  resetPassword: (data: { token: string; new_password: string }) =>
    payload<{ message: string }>(api.post('/auth/reset-password', data)),
}

export const teamsApi = {
  list: () => payload<Team[]>(api.get('/teams')),
  create: (data: { name: string; description?: string }) =>
    payload<Team>(api.post('/teams', data)),
  get: (teamId: string) => payload<Team>(api.get(`/teams/${teamId}`)),
  update: (teamId: string, data: { name?: string; description?: string }) =>
    payload<Team>(api.patch(`/teams/${teamId}`, data)),
  delete: (teamId: string) => payload<void>(api.delete(`/teams/${teamId}`)),
  inviteMember: (teamId: string, data: { email: string; role: string }) =>
    payload<TeamMember>(api.post(`/teams/${teamId}/members`, data)),
  updateMember: (teamId: string, userId: string, data: { role: string }) =>
    payload<TeamMember>(api.patch(`/teams/${teamId}/members/${userId}`, data)),
  removeMember: (teamId: string, userId: string) =>
    payload<void>(api.delete(`/teams/${teamId}/members/${userId}`)),
}

export const projectsApi = {
  list: (teamId: string) => payload<Project[]>(api.get(`/teams/${teamId}/projects`)),
  create: (teamId: string, data: { name: string; description?: string; key_prefix: string }) =>
    payload<Project>(api.post(`/teams/${teamId}/projects`, data)),
  get: (teamId: string, projectId: string) =>
    payload<Project>(api.get(`/teams/${teamId}/projects/${projectId}`)),
  update: (teamId: string, projectId: string, data: { name?: string; description?: string }) =>
    payload<Project>(api.patch(`/teams/${teamId}/projects/${projectId}`, data)),
  delete: (teamId: string, projectId: string) =>
    payload<void>(api.delete(`/teams/${teamId}/projects/${projectId}`)),
}

export const tasksApi = {
  mine: () => payload<{
    total: number
    in_progress: number
    done: number
    overdue: number
    due_soon: number
    tasks: Task[]
  }>(api.get('/tasks/mine')),
  list: (projectId: string, params?: {
    status?: string
    assignee_id?: string
    priority?: string
    search?: string
  }) => payload<Task[]>(api.get(`/projects/${projectId}/tasks`, { params })),
  create: (projectId: string, data: {
    title: string
    description?: string
    status?: string
    priority?: string
    assignee_id?: string | null
    story_points?: number | null
    due_date?: string | null
  }) => payload<Task>(api.post(`/projects/${projectId}/tasks`, data)),
  get: (taskId: string) => payload<Task>(api.get(`/tasks/${taskId}`)),
  update: (projectId: string, taskId: string, data: Partial<Task>) =>
    payload<Task>(api.patch(`/projects/${projectId}/tasks/${taskId}`, data)),
  move: (projectId: string, taskId: string, data: { status: string; position: number }) =>
    payload<Task>(api.patch(`/projects/${projectId}/tasks/${taskId}/move`, data)),
  assign: (projectId: string, taskId: string, data: { assignee_id: string | null }) =>
    payload<Task>(api.patch(`/projects/${projectId}/tasks/${taskId}/assign`, data)),
  getPriority: (taskId: string) => payload<AIPriority>(api.post(`/tasks/${taskId}/priority`)),
  delete: (projectId: string, taskId: string) =>
    payload<void>(api.delete(`/projects/${projectId}/tasks/${taskId}`)),
}

export const commentsApi = {
  list: (taskId: string, page = 1, size = 50) =>
    payload<Comment[]>(api.get(`/tasks/${taskId}/comments`, { params: { page, size } })),
  create: (taskId: string, data: { content: string }) =>
    payload<Comment>(api.post(`/tasks/${taskId}/comments`, data)),
  update: (taskId: string, commentId: string, data: { content: string }) =>
    payload<Comment>(api.patch(`/tasks/${taskId}/comments/${commentId}`, data)),
  delete: (taskId: string, commentId: string) =>
    payload<void>(api.delete(`/tasks/${taskId}/comments/${commentId}`)),
}

export const aiApi = {
  standupSummary: (data: { user_name: string; activities: any[]; date: string }) =>
    payload<StandupSummary>(api.post('/ai/standup-summary', data)),
  taskPriority: (data: {
    task_title: string
    task_description?: string
    due_date?: string
    assignee_workload: number
    project_velocity: number
  }) => payload<AIPriority>(api.post('/ai/task-priority', data)),
  myStandup: (date: string) =>
    payload<StandupSummary>(api.post('/ai/my-standup', null, { params: { date } })),
  projectInsights: (projectId: string) =>
    payload<{ ai_summary: string; summary_source: 'ai' | 'rules' }>(api.get(`/ai/insights/${projectId}`)),
}

export const notificationsApi = {
  getPreferences: () => payload<NotificationPreferences>(api.get('/notifications/preferences')),
  updatePreferences: (data: Partial<NotificationPreferences>) =>
    payload<NotificationPreferences>(api.patch('/notifications/preferences', data)),
}
