'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Team } from '@/types'
import { Users, FolderKanban, Settings, MoreHorizontal } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown'
import { teamsApi } from '@/lib/api'
import { apiErrorMessage, getRoleColor } from '@/lib/utils'
import { useUIStore } from '@/store/uiStore'

interface TeamCardProps {
  team: Team
  userRole: string
  currentUserId?: string
}

export function TeamCard({ team, userRole, currentUserId }: TeamCardProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const addToast = useUIStore((state) => state.addToast)
  const canManage = userRole === 'owner' || userRole === 'admin'
  const isOwner = userRole === 'owner'

  const leaveMutation = useMutation({
    mutationFn: () => teamsApi.removeMember(team.id, currentUserId ?? ''),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] })
      queryClient.invalidateQueries({ queryKey: ['me'] })
      addToast({ type: 'success', message: `You left ${team.name}` })
    },
    onError: (error) => {
      addToast({ type: 'error', message: apiErrorMessage(error, 'Could not leave the team') })
    },
  })

  const handleLeave = () => {
    if (!currentUserId) return
    if (window.confirm(`Leave "${team.name}"? You will lose access to its projects and tasks.`)) {
      leaveMutation.mutate()
    }
  }

  const menuItems: DropdownItem[] = [
    {
      label: 'Open Team',
      onClick: () => router.push(`/teams/${team.id}`),
      icon: <FolderKanban className="h-4 w-4" />,
    },
    ...(canManage
      ? [
          {
            label: 'Settings',
            onClick: () => router.push(`/teams/${team.id}?tab=settings`),
            icon: <Settings className="h-4 w-4" />,
          },
        ]
      : []),
    ...(!isOwner && currentUserId
      ? [
          {
            label: 'Leave Team',
            onClick: handleLeave,
            icon: <Users className="h-4 w-4" />,
            destructive: true,
            disabled: leaveMutation.isPending,
          },
        ]
      : []),
  ]

  return (
    <div className="card relative p-4 hover:shadow-md transition-shadow group">
      <Link href={`/teams/${team.id}`} className="block pr-10">
        <div className="flex items-start gap-4">
          <div className="h-12 w-12 shrink-0 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
            <FolderKanban className="h-6 w-6 text-primary-600 dark:text-primary-400" />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-surface-900 dark:text-surface-100 truncate">
              {team.name}
            </h3>
            <p className="text-sm text-surface-500 dark:text-surface-400 truncate">@{team.slug}</p>
          </div>
        </div>

        {team.description && (
          <p className="mt-3 text-sm text-surface-600 dark:text-surface-400 line-clamp-2">
            {team.description}
          </p>
        )}

        <div className="mt-4 flex items-center gap-2">
          <Badge variant="secondary" className={getRoleColor(userRole)}>
            {userRole.charAt(0).toUpperCase() + userRole.slice(1)}
          </Badge>
          <span className="text-sm text-surface-500 dark:text-surface-400">Team workspace</span>
        </div>
      </Link>

      <div className="absolute right-3 top-3">
        <Dropdown
          trigger={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${team.name}`}
              className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
            >
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          }
          items={menuItems}
        />
      </div>
    </div>
  )
}
