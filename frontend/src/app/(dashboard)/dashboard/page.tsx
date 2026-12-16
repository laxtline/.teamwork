'use client'

import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { useQuery } from '@tanstack/react-query'
import { teamsApi, tasksApi } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { TASK_STATUSES } from '@/lib/constants'
import { formatDate, getPriorityColor } from '@/lib/utils'

export default function DashboardPage() {
  const { data: session } = useSession()
  const userId = session?.user?.id
  const tasks = useQuery({
    queryKey: ['my-tasks', userId],
    queryFn: tasksApi.mine,
    enabled: Boolean(userId),
  })
  const teams = useQuery({
    queryKey: ['teams'],
    queryFn: teamsApi.list,
    enabled: Boolean(userId),
  })
  const metrics = tasks.data && [
    ['Assigned', tasks.data.total],
    ['In Progress', tasks.data.in_progress],
    ['Done', tasks.data.done],
    ['Overdue', tasks.data.overdue],
    ['Due in 7 days', tasks.data.due_soon],
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader><CardTitle>My Tasks</CardTitle></CardHeader>
          <CardContent>
            {tasks.isPending ? (
              <p role="status" className="rounded-md bg-surface-100 p-4 text-sm dark:bg-surface-800">Loading tasks...</p>
            ) : tasks.isError ? (
              <div role="alert" className="space-y-3">
                <p>Could not load your tasks.</p>
                <Button variant="outline" size="sm" onClick={() => tasks.refetch()}>Retry</Button>
              </div>
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-3 border-b pb-4 sm:grid-cols-5">
                  {metrics?.map(([label, count]) => (
                    <div key={label} className="min-w-0">
                      <dt className="text-sm text-surface-600 dark:text-surface-400">{label}</dt>
                      <dd className="text-xl font-semibold tabular-nums">{count}</dd>
                    </div>
                  ))}
                </dl>
                {tasks.data.tasks.length === 0 ? (
                  <p className="pt-4 text-surface-600 dark:text-surface-400">You have no open tasks assigned to you.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {tasks.data.tasks.map((task) => (
                      <li key={task.id}>
                        <Link href={'/tasks/' + task.id} className="block rounded-md px-2 py-3 hover:bg-surface-100 dark:hover:bg-surface-800">
                          <p className="font-medium">{task.title}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-surface-600 dark:text-surface-400">
                            <span>{TASK_STATUSES.find((column) => column.value === task.status)?.label}</span>
                            <Badge variant="outline" className={getPriorityColor(task.priority)}>{task.priority}</Badge>
                            {task.due_date && <time dateTime={task.due_date}>{formatDate(task.due_date)}</time>}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Your Teams</CardTitle></CardHeader>
          <CardContent>
            {teams.isPending ? (
              <p role="status" className="rounded-md bg-surface-100 p-4 text-sm dark:bg-surface-800">Loading teams...</p>
            ) : teams.isError ? (
              <div role="alert" className="space-y-3">
                <p>Could not load your teams.</p>
                <Button variant="outline" size="sm" onClick={() => teams.refetch()}>Retry</Button>
              </div>
            ) : teams.data.length ? (
              <ul className="divide-y divide-border">
                {teams.data.map((team) => (
                  <li key={team.id}>
                    <Link className="block rounded-md px-2 py-3 font-medium hover:bg-surface-100 dark:hover:bg-surface-800" href={'/teams/' + team.id}>
                      {team.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-surface-600 dark:text-surface-400">
                No teams yet. <Link href="/teams" className="text-primary-700 underline dark:text-primary-300">Go to Teams</Link>
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
