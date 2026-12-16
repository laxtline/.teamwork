'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { KanbanColumn } from './KanbanColumn'
import { TaskModal, TaskAssignee } from './TaskModal'
import { Button } from '@/components/ui/Button'
import { useWebSocket } from '@/hooks/useWebSocket'
import { Task, TaskPriority, TaskStatus } from '@/types'
import { tasksApi } from '@/lib/api'
import { TASK_PRIORITIES, TASK_STATUSES } from '@/lib/constants'
import { apiErrorMessage } from '@/lib/utils'

interface KanbanBoardProps {
  projectId: string
  tasks: Task[]
  members: TaskAssignee[]
}

export function KanbanBoard({ projectId, tasks, members }: KanbanBoardProps) {
  const client = useQueryClient()
  const [showCreate, setShowCreate] = useState(false)
  const [priority, setPriority] = useState<TaskPriority | ''>('')
  const [search, setSearch] = useState('')
  const queryKey = ['tasks', projectId]

  const refresh = () => {
    client.invalidateQueries({ queryKey })
    client.invalidateQueries({ queryKey: ['my-tasks'] })
  }
  const move = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: TaskStatus }) => {
      const last = Math.max(0, ...tasks.filter((task) => task.status === status).map((task) => task.position))
      return tasksApi.move(projectId, taskId, { status, position: last + 1 })
    },
    onSuccess: (updated) => {
      client.setQueryData<Task[]>(queryKey, (current) =>
        current?.map((task) => task.id === updated.id ? updated : task)
      )
      refresh()
    },
  })
  useWebSocket({
    projectId,
    onTaskMoved: refresh,
    onTaskCreated: refresh,
    onTaskUpdated: refresh,
    onTaskDeleted: refresh,
  })

  function moveTask(taskId: string, status: TaskStatus) {
    if (!move.isPending && tasks.some((task) => task.id === taskId)) {
      move.mutate({ taskId, status })
    }
  }

  const assigneeNames = Object.fromEntries(members.map((member) => [member.id, member.full_name]))
  const visibleTasks = tasks.filter((task) =>
    (!priority || task.priority === priority)
    && task.title.toLowerCase().includes(search.trim().toLowerCase())
  )

  return (
    <section aria-label="Project board" className="flex min-w-0 flex-col">
      <div className="flex flex-wrap items-end gap-3 border-b border-border px-4 py-3">
        <label className="grid gap-1 text-sm">
          Find tasks
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
            className="h-9 w-40 rounded-md border border-input bg-background px-2 sm:w-56" />
        </label>
        <label className="grid gap-1 text-sm">
          Priority
          <select value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority | '')}
            className="h-9 rounded-md border border-input bg-background px-2">
            <option value="">All priorities</option>
            {TASK_PRIORITIES.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
          </select>
        </label>
        <Button className="ml-auto" onClick={() => setShowCreate(true)}>New task</Button>
      </div>
      {move.isError && <p role="alert" className="mx-4 mt-3 text-sm text-red-700 dark:text-red-400">{apiErrorMessage(move.error, 'Could not move the task. Try again.')}</p>}
      {(priority || search) && visibleTasks.length === 0 && <p className="px-4 pt-3 text-sm">No tasks match your filters.</p>}
      <div className="flex min-w-0 gap-3 overflow-x-auto px-4 py-4">
        {TASK_STATUSES.map(({ value, label }) => (
          <KanbanColumn key={value} status={value} title={label}
            tasks={visibleTasks.filter((task) => task.status === value).sort((a, b) => a.position - b.position)}
            onTaskMove={moveTask} moving={move.isPending} assigneeNames={assigneeNames} />
        ))}
      </div>
      {showCreate && <TaskModal isOpen onClose={() => setShowCreate(false)} task={null}
        defaultStatus="backlog" members={members}
        onSubmit={async (data) => {
          await tasksApi.create(projectId, data)
          refresh()
        }} />}
    </section>
  )
}
