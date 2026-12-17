'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { tasksApi, commentsApi, teamsApi } from '@/lib/api'
import { CommentThread } from '@/components/tasks/CommentThread'
import { ActivityLog } from '@/components/tasks/ActivityLog'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { TaskModal } from '@/components/kanban/TaskModal'
import { Dropdown } from '@/components/ui/Dropdown'
import { Avatar } from '@/components/ui/Avatar'
import { ArrowLeft, MoreHorizontal, Edit, Trash2, MessageSquare, Calendar, GitBranch } from 'lucide-react'
import { TASK_STATUSES } from '@/lib/constants'
import { Task, Comment } from '@/types'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { formatDate, formatRelativeTime, getStatusColor, getPriorityColor, cn, apiErrorMessage } from '@/lib/utils'
import { useState } from 'react'
import { useWebSocket } from '@/hooks/useWebSocket'
import { useSession } from 'next-auth/react'

export default function TaskDetailPage() {
  const params = useParams()
  const taskId = params.taskId as string
  const router = useRouter()
  const queryClient = useQueryClient()
  const { data: session } = useSession()
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [newComment, setNewComment] = useState('')

  const { data: task, isLoading } = useQuery({
    queryKey: ['tasks', taskId],
    queryFn: () => tasksApi.get(taskId),
    enabled: !!taskId,
  })

  const team = useQuery({
    queryKey: ['teams', task?.team_id],
    queryFn: () => teamsApi.get(task?.team_id ?? ''),
    enabled: Boolean(isEditOpen && task?.team_id),
  })

  const { data: comments } = useQuery({
    queryKey: ['comments', taskId],
    queryFn: () => commentsApi.list(taskId),
    enabled: !!taskId,
  })

  const updateTaskMutation = useMutation({
    mutationFn: (data: Partial<Task>) => tasksApi.update(task?.project_id ?? '', taskId, data),
    onSuccess: (updatedTask) => {
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] })
      queryClient.invalidateQueries({ queryKey: ['tasks', updatedTask.project_id] })
      queryClient.invalidateQueries({ queryKey: ['my-tasks'] })
      queryClient.invalidateQueries({ queryKey: ['comments', taskId] })
      setIsEditOpen(false)
    },
  })

  const deleteTaskMutation = useMutation({
    mutationFn: () => tasksApi.delete(task?.project_id ?? '', taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['my-tasks'] })
      router.back()
    },
  })

  const createCommentMutation = useMutation({
    mutationFn: (content: string) => commentsApi.create(taskId, { content }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', taskId] })
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] })
      setNewComment('')
    },
  })



  useWebSocket({
    projectId: task?.project_id,
    onCommentCreated: (comment: Comment) => {
      if (comment.task_id !== taskId || comment.user_id === session?.user?.id) return
      queryClient.invalidateQueries({ queryKey: ['comments', taskId] })
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] })
    },
    onCommentUpdated: (comment: Comment) => {
      if (comment.task_id === taskId) queryClient.invalidateQueries({ queryKey: ['comments', taskId] })
    },
    onCommentDeleted: (event: { task_id: string }) => {
      if (event.task_id === taskId) queryClient.invalidateQueries({ queryKey: ['comments', taskId] })
    },
    onTaskMoved: (event: { task_id: string }) => {
      if (event.task_id === taskId) queryClient.invalidateQueries({ queryKey: ['tasks', taskId] })
    },
    onTaskUpdated: (updatedTask: Task) => {
      if (updatedTask.id !== taskId) return
      queryClient.invalidateQueries({ queryKey: ['tasks', taskId] })
      queryClient.invalidateQueries({ queryKey: ['my-tasks'] })
    },
  })

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (!task) {
    return (
      <div className="p-6 text-center space-y-4">
        <h1 className="text-2xl font-bold">Task not found</h1>
        <Button variant="outline" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Go Back
        </Button>
      </div>
    )
  }

  const handleAddComment = () => {
    if (newComment.trim()) {
      createCommentMutation.mutate(newComment)
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button aria-label="Go back" variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-2xl font-bold">{task.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Dropdown
            trigger={
              <Button aria-label="Task actions" variant="ghost" size="icon">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            }
            items={[
              {
                label: 'Edit Task',
                onClick: () => setIsEditOpen(true),
                icon: <Edit className="h-4 w-4" />,
              },
              {
                label: 'Delete Task',
                onClick: () => {
                  if (confirm('Delete this task?')) deleteTaskMutation.mutate()
                },
                icon: <Trash2 className="h-4 w-4" />,
                destructive: true,
                disabled: deleteTaskMutation.isPending,
              },
            ]}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5" />
                Description
              </CardTitle>
            </CardHeader>
            <CardContent>
              {task.description ? (
                <p className="whitespace-pre-wrap text-surface-700 dark:text-surface-300">{task.description}</p>
              ) : (
                <Button variant="ghost" onClick={() => setIsEditOpen(true)} className="text-surface-500 hover:text-primary-600">
                  Add a description...
                </Button>
              )}
            </CardContent>
          </Card>


          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5" />
                Comments ({comments?.length || 0})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <CommentThread
                taskId={taskId}
                comments={comments || []}
                newComment={newComment}
                setNewComment={setNewComment}
                onAddComment={handleAddComment}
                currentUserId={session?.user?.id}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GitBranch className="h-5 w-5" />
                Activity Log
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ActivityLog activities={task.activities || []} />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-xs font-medium text-surface-500 uppercase tracking-wider">Status</label>
                <div className="mt-1">
                  <Badge variant="outline" className={cn(getStatusColor(task.status), 'text-sm')}>
                    {TASK_STATUSES.find(({ value }) => value === task.status)?.label}
                  </Badge>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-surface-500 uppercase tracking-wider">Priority</label>
                <div className="mt-1">
                  <Badge variant="outline" className={getPriorityColor(task.priority)}>
                    {task.priority}
                  </Badge>
                </div>
              </div>

              {task.assignee && (
                <div>
                  <label className="text-xs font-medium text-surface-500 uppercase tracking-wider">Assignee</label>
                  <div className="mt-1 flex items-center gap-2">
                    <Avatar src={task.assignee.avatar_url} name={task.assignee.full_name} size="sm" />
                    <span className="font-medium">{task.assignee.full_name}</span>
                  </div>
                </div>
              )}

              {task.reporter && (
                <div>
                  <label className="text-xs font-medium text-surface-500 uppercase tracking-wider">Reporter</label>
                  <div className="mt-1 flex items-center gap-2">
                    <Avatar src={task.reporter.avatar_url} name={task.reporter.full_name} size="sm" />
                    <span className="font-medium">{task.reporter.full_name}</span>
                  </div>
                </div>
              )}

              {task.due_date && (
                <div>
                  <label className="text-xs font-medium text-surface-500 uppercase tracking-wider">Due Date</label>
                  <div className="mt-1 flex items-center gap-2 text-surface-700 dark:text-surface-300">
                    <Calendar className="h-4 w-4" />
                    <span>{formatDate(task.due_date)}</span>
                  </div>
                </div>
              )}

              {task.story_points !== null && (
                <div>
                  <label className="text-xs font-medium text-surface-500 uppercase tracking-wider">Story Points</label>
                  <div className="mt-1 font-medium">{task.story_points}</div>
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-surface-500 uppercase tracking-wider">Created</label>
                <div className="mt-1 text-surface-600 dark:text-surface-400">{formatRelativeTime(task.created_at)}</div>
              </div>

              <div>
                <label className="text-xs font-medium text-surface-500 uppercase tracking-wider">Updated</label>
                <div className="mt-1 text-surface-600 dark:text-surface-400">{formatRelativeTime(task.updated_at)}</div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {deleteTaskMutation.isError && <p role="alert">{apiErrorMessage(deleteTaskMutation.error, 'Could not delete this task.')}</p>}
      {isEditOpen && team.isPending && <p role="status">Loading team members...</p>}
      {isEditOpen && team.isError && (
        <div role="alert" className="space-y-2">
          <p>Could not load team members.</p>
          <Button variant="outline" onClick={() => team.refetch()}>Retry</Button>
          <Button variant="ghost" onClick={() => setIsEditOpen(false)}>Cancel</Button>
        </div>
      )}
      {isEditOpen && team.data && (
        <TaskModal
          isOpen
          onClose={() => setIsEditOpen(false)}
          task={task}
          defaultStatus={task.status}
          members={team.data.members?.map((member) => ({
            id: member.user_id,
            full_name: member.user_full_name,
            avatar_url: member.user_avatar_url,
          }))}
          onSubmit={async (data) => { await updateTaskMutation.mutateAsync(data) }}
        />
      )}
    </div>
  )
}
