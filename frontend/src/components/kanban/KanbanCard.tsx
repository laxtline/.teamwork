'use client'

import Link from 'next/link'
import { Task, TaskStatus } from '@/types'
import { cn, formatDate, getPriorityColor } from '@/lib/utils'
import { TASK_STATUSES } from '@/lib/constants'
import { Badge } from '@/components/ui/Badge'

interface KanbanCardProps {
  task: Task
  onTaskMove: (taskId: string, status: TaskStatus) => void
  moving: boolean
  assigneeName?: string
}

export function KanbanCard({ task, onTaskMove, moving, assigneeName }: KanbanCardProps) {
  return (
    <li data-testid="kanban-card" draggable={!moving}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('application/teampulse-task', task.id)
      }}
      className="space-y-2 rounded-md border border-border bg-card p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <Link href={'/tasks/' + task.id} className="break-words font-medium hover:underline">{task.title}</Link>
        <Badge variant="outline" className={cn('capitalize', getPriorityColor(task.priority))}>{task.priority}</Badge>
      </div>
      <p className="truncate text-xs text-surface-600 dark:text-surface-400">{assigneeName || (task.assignee_id ? 'Former member' : 'Unassigned')}</p>
      {task.due_date && (
        <time className="block text-xs text-surface-600 dark:text-surface-400" dateTime={task.due_date}>
          Due {formatDate(task.due_date)}
        </time>
      )}
      <select aria-label={'Move ' + task.title} value={task.status} disabled={moving}
        className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs"
        onChange={(event) => onTaskMove(task.id, event.target.value as TaskStatus)}>
        {TASK_STATUSES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </li>
  )
}
