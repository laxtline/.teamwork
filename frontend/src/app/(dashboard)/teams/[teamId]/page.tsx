'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { teamsApi } from '@/lib/api'
import { PageHeader } from '@/components/layout/PageHeader'
import { MemberTable } from '@/components/teams/MemberTable'
import { InviteModal } from '@/components/teams/InviteModal'
import { ProjectModal } from '@/components/teams/ProjectModal'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/Tabs'
import { Plus, FolderKanban, Settings } from 'lucide-react'
import { apiErrorMessage, getRoleColor } from '@/lib/utils'
import { Team, Project } from '@/types'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useUIStore } from '@/store/uiStore'

export default function TeamDetailPage() {
  const params = useParams()
  const teamId = params.teamId as string
  const queryClient = useQueryClient()
  const { data: session } = useSession()
  const addToast = useUIStore((state) => state.addToast)
  const [isInviteOpen, setIsInviteOpen] = useState(false)
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)

  const { data: team, isLoading } = useQuery({
    queryKey: ['teams', teamId],
    // Resolve old links that use a slug to the ID the API expects.
    queryFn: async () => {
      const teams = await teamsApi.list()
      const match = teams.find((t) => t.id === teamId || t.slug === teamId)
      if (!match) throw new Error('Team not found')
      return teamsApi.get(match.id)
    },
    enabled: !!teamId,
  })

  const updateMemberMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      teamsApi.updateMember(team?.id ?? teamId, userId, { role }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams', teamId] })
      addToast({ type: 'success', message: 'Member role updated' })
    },
    onError: (error) => {
      addToast({ type: 'error', message: apiErrorMessage(error, 'Could not update the member role') })
    },
  })

  const removeMemberMutation = useMutation({
    mutationFn: (userId: string) => teamsApi.removeMember(team?.id ?? teamId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams', teamId] })
      addToast({ type: 'success', message: 'Member removed from team' })
    },
    onError: (error) => {
      addToast({ type: 'error', message: apiErrorMessage(error, 'Could not remove the member') })
    },
  })

  const inviteMutation = useMutation({
    mutationFn: (data: { email: string; role: string }) =>
      teamsApi.inviteMember(team?.id ?? teamId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams', teamId] })
      setIsInviteOpen(false)
      addToast({ type: 'success', message: 'Member added to the team' })
    },
    onError: (error) => {
      addToast({ type: 'error', message: apiErrorMessage(error, 'Could not add the member') })
    },
  })

  const currentUserId = session?.user?.id ?? ''
  const currentUserRole =
    team?.members?.find((member) => member.user_id === currentUserId)?.role ?? 'viewer'
  const isOwner = currentUserRole === 'owner'
  const canManageTeam = isOwner || currentUserRole === 'admin'

  // Deep links such as /teams/<id>?tab=settings from the team card menu.
  useEffect(() => {
    if (!team || !canManageTeam) return
    if (new URLSearchParams(window.location.search).get('tab') !== 'settings') return
    const tab = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      (button) => button.textContent?.trim() === 'Settings'
    )
    tab?.click()
  }, [team, canManageTeam])

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (!team) {
    return (
      <div className="p-6 text-center">
        <h1 className="text-2xl font-bold">Team not found</h1>
      </div>
    )
  }

  return (
    <div className="p-6 space-y-6">
      <PageHeader
        title={team.name}
        description={team.description || 'Team workspace for collaboration'}
        action={
          <div className="flex gap-2">
            {canManageTeam && (
              <Button variant="outline" onClick={() => setIsInviteOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Invite Member
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => {
                setEditingProject(null)
                setIsProjectModalOpen(true)
              }}
            >
              <Plus className="h-4 w-4 mr-2" />
              New Project
            </Button>
            {canManageTeam && (
              <Button variant="outline" onClick={() => setIsSettingsOpenViaTab()}>
                <Settings className="h-4 w-4 mr-2" />
                Settings
              </Button>
            )}
          </div>
        }
      />

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          {canManageTeam && <TabsTrigger value="settings">Settings</TabsTrigger>}
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-6 md:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Projects</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">{team.projects?.length || 0}</p>
                <p className="text-surface-500">Total projects</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Members</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">{team.members?.length || 0}</p>
                <p className="text-surface-500">Team members</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Tasks</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">{team.projects?.reduce((acc, p) => acc + (p.task_count || 0), 0) || 0}</p>
                <p className="text-surface-500">Total tasks</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Recent Projects</CardTitle>
              </CardHeader>
              <CardContent>
                {team.projects?.length === 0 ? (
                  <p className="text-surface-500 text-center py-8">No projects yet</p>
                ) : (
                  <div className="space-y-3">
                    {team.projects?.slice(0, 5).map((project) => (
                      <Link
                        key={project.id}
                        href={`/teams/${team.id}/projects/${project.id}`}
                        className="flex items-center justify-between p-3 rounded-lg hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                            <FolderKanban className="h-5 w-5 text-primary-600 dark:text-primary-400" />
                          </div>
                          <div>
                            <p className="font-medium">{project.name}</p>
                            <p className="text-sm text-surface-500">{project.key_prefix} • {project.task_count || 0} tasks</p>
                          </div>
                        </div>
                        <Badge variant="secondary">{project.task_count || 0} tasks</Badge>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Team Members</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {team.members?.map((member) => (
                    <div key={member.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors">
                      <div className="flex items-center gap-3">
                        <Avatar src={member.user_avatar_url} name={member.user_full_name} size="sm" />
                        <div>
                          <p className="font-medium">{member.user_full_name}</p>
                          <p className="text-sm text-surface-500">{member.user_email}</p>
                        </div>
                        <Badge variant="outline" className={getRoleColor(member.role)}>
                          {member.role}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="projects">
          <div className="flex justify-end mb-4">
            <Button onClick={() => {
              setEditingProject(null)
              setIsProjectModalOpen(true)
            }}>
              <Plus className="h-4 w-4 mr-2" />
              New Project
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {team.projects?.map((project) => (
              <Link key={project.id} href={`/teams/${team.id}/projects/${project.id}`}>
                <Card className="h-full hover:border-primary-400 transition-colors">
                  <CardContent className="p-6 space-y-2">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                        <FolderKanban className="h-5 w-5 text-primary-600 dark:text-primary-400" />
                      </div>
                      <div>
                        <p className="font-medium">{project.name}</p>
                        <p className="text-sm text-surface-500">{project.key_prefix}</p>
                      </div>
                    </div>
                    {project.description && (
                      <p className="text-sm text-surface-500 line-clamp-2">{project.description}</p>
                    )}
                    <Badge variant="secondary">{project.task_count || 0} tasks</Badge>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="members">
          <MemberTable
            members={team.members || []}
            currentUserId={currentUserId}
            currentUserRole={currentUserRole}
            onUpdateRole={(userId, role) => updateMemberMutation.mutate({ userId, role })}
            onRemoveMember={(userId) => removeMemberMutation.mutate(userId)}
          />
        </TabsContent>

        {canManageTeam && (
          <TabsContent value="settings">
            <TeamSettingsForm team={team} isOwner={isOwner} />
          </TabsContent>
        )}
      </Tabs>

      <InviteModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        onSubmit={inviteMutation.mutateAsync}
        isLoading={inviteMutation.isPending}
      />

      <ProjectModal
        teamId={team.id}
        isOpen={isProjectModalOpen}
        onClose={() => {
          setIsProjectModalOpen(false)
          setEditingProject(null)
        }}
        project={editingProject || undefined}
      />
    </div>
  )

  function setIsSettingsOpenViaTab() {
    const tab = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      (button) => button.textContent?.trim() === 'Settings'
    )
    tab?.click()
  }

}

function TeamSettingsForm({ team, isOwner }: { team: Team; isOwner: boolean }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const addToast = useUIStore((state) => state.addToast)
  const [name, setName] = useState(team.name)
  const [description, setDescription] = useState(team.description || '')

  const updateMutation = useMutation({
    mutationFn: () => teamsApi.update(team.id, { name: name.trim(), description }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams', team.id] })
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      addToast({ type: 'success', message: 'Team updated' })
    },
    onError: (error) => {
      addToast({ type: 'error', message: apiErrorMessage(error, 'Could not update the team') })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => teamsApi.delete(team.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      addToast({ type: 'success', message: 'Team deleted' })
      router.push('/teams')
    },
    onError: (error) => {
      addToast({ type: 'error', message: apiErrorMessage(error, 'Could not delete the team') })
    },
  })

  const handleDelete = () => {
    if (window.confirm(`Delete "${team.name}"? All projects, tasks and member data in it will be removed.`)) {
      deleteMutation.mutate()
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Team Settings</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <label htmlFor="team-name" className="label">Team Name</label>
          <input
            id="team-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={255}
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="team-description" className="label">Description</label>
          <textarea
            id="team-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={1000}
            rows={3}
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
        </div>
        <div>
          <Button
            onClick={() => updateMutation.mutate()}
            loading={updateMutation.isPending}
            disabled={!name.trim()}
          >
            Save Changes
          </Button>
        </div>
        <div className="border-t border-border pt-4">
          <h4 className="font-medium text-red-600 mb-2">Danger Zone</h4>
          <p className="text-sm text-surface-500 mb-4">
            Deleting this team will permanently remove all projects, tasks, and member data.
          </p>
          {isOwner ? (
            <Button variant="destructive" onClick={handleDelete} loading={deleteMutation.isPending}>
              Delete Team
            </Button>
          ) : (
            <p className="text-sm text-surface-500">Only the team owner can delete this team.</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
