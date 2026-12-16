'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { projectsApi, tasksApi, teamsApi } from '@/lib/api'
import { KanbanBoard } from '@/components/kanban/KanbanBoard'
import { Button } from '@/components/ui/Button'
import { ArrowLeft, BarChart3, Settings } from 'lucide-react'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import Link from 'next/link'

export default function ProjectKanbanPage() {
  const params = useParams()
  const teamId = params.teamId as string
  const projectId = params.projectId as string
  const router = useRouter()

  const { data: project, isLoading } = useQuery({
    queryKey: ['projects', projectId],
    queryFn: () => projectsApi.get(teamId, projectId),
    enabled: !!projectId,
  })

  const taskQuery = useQuery({
    queryKey: ['tasks', projectId],
    queryFn: () => tasksApi.list(projectId),
    enabled: !!projectId,
  })

  const { data: team } = useQuery({
    queryKey: ['teams', teamId],
    queryFn: () => teamsApi.get(teamId),
    enabled: !!teamId,
  })

  const members = (team?.members ?? []).map((member) => ({
    id: member.user_id,
    full_name: member.user_full_name,
    avatar_url: member.user_avatar_url,
  }))

  if (isLoading || taskQuery.isPending) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (!project) {
    return (
      <div className="p-6 text-center space-y-4">
        <h1 className="text-2xl font-bold">Project not found</h1>
        <Button variant="outline" onClick={() => router.push(`/teams/${teamId}`)}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back to Team
        </Button>
      </div>
    )
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background p-4">
        <div className="flex items-center gap-4">
          <Button aria-label="Back to team" variant="ghost" size="icon" onClick={() => router.push(`/teams/${teamId}`)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold">{project.name}</h1>
            <p className="text-sm text-surface-500">
              {project.key_prefix} • {taskQuery.data?.length ?? '-'} tasks
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/teams/${teamId}/projects/${project.id}/analytics`}>
            <Button variant="outline" size="sm">
              <BarChart3 className="h-4 w-4 mr-2" />
              Analytics
            </Button>
          </Link>
          <Link href={`/teams/${teamId}/projects/${project.id}/settings`}>
            <Button variant="outline" size="sm">
              <Settings className="h-4 w-4 mr-2" />
              Settings
            </Button>
          </Link>
        </div>
      </div>

      {taskQuery.isError ? (
        <div role="alert" className="space-y-3 p-4">
          <p>Could not load the board.</p>
          <Button variant="outline" onClick={() => taskQuery.refetch()}>Retry</Button>
        </div>
      ) : (
        <KanbanBoard projectId={projectId} tasks={taskQuery.data ?? []} members={members} />
      )}
    </div>
  )
}
