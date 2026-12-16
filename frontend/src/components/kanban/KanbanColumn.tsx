'use client'

import { KanbanCard } from './KanbanCard'
import { Task, TaskStatus } from '@/types'

interface KanbanColumnProps {
  status: TaskStatus
  title: string
  tasks: Task[]
  onTaskMove: (taskId: string, status: TaskStatus) => void
  moving: boolean
  assigneeNames: Record<string, string>
}

export function KanbanColumn({ status, title, tasks, onTaskMove, moving, assigneeNames }: KanbanColumnProps) {
  return (
    <section data-testid="kanban-column" aria-label={title}
      className="flex min-h-60 w-60 shrink-0 flex-col rounded-lg border border-border bg-surface-50 dark:bg-surface-900"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        const taskId = event.dataTransfer.getData('application/teampulse-task')
        if (taskId) onTaskMove(taskId, status)
      }}>
      <header className="flex items-center justify-between border-b border-border px-3 py-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="text-sm tabular-nums text-surface-600 dark:text-surface-400">{tasks.length}</span>
      </header>
      {tasks.length === 0 ? (
        <p className="p-3 text-sm text-surface-600 dark:text-surface-400">No tasks</p>
      ) : (
        <ul className="max-h-[60vh] space-y-2 overflow-y-auto p-2">
          {tasks.map((task) => <KanbanCard key={task.id} task={task} assigneeName={assigneeNames[task.assignee_id ?? '']} onTaskMove={onTaskMove} moving={moving} />)}
        </ul>
      )}
    </section>
  )
}
