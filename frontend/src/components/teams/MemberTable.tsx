'use client'

import { TeamMember } from '@/types'
import { getRoleColor } from '@/lib/utils'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { Dropdown, DropdownItem } from '@/components/ui/Dropdown'
import { MoreHorizontal, UserCog, UserX } from 'lucide-react'

interface MemberTableProps {
  members: TeamMember[]
  currentUserId: string
  currentUserRole: string
  onUpdateRole: (userId: string, role: string) => void
  onRemoveMember: (userId: string) => void
}

export function MemberTable({
  members,
  currentUserId,
  currentUserRole,
  onUpdateRole,
  onRemoveMember,
}: MemberTableProps) {
  const canManage = (member: TeamMember) => {
    if (member.user_id === currentUserId) return false
    if (member.role === 'owner') return false
    // Owners can manage admins, members and viewers; admins can only manage members and viewers.
    if (currentUserRole === 'owner') return true
    if (currentUserRole === 'admin') return member.role !== 'admin'
    return false
  }

  const getRoleOptions = (member: TeamMember) => {
    const options: DropdownItem[] = []

    if (canManage(member)) {
      ;['admin', 'member', 'viewer'].forEach((role) => {
        if (role !== member.role) {
          options.push({
            label: `Change to ${role.charAt(0).toUpperCase() + role.slice(1)}`,
            onClick: () => onUpdateRole(member.user_id, role),
            icon: <UserCog className="h-4 w-4" />,
          })
        }
      })

      options.push({
        label: 'Remove from team',
        onClick: () => onRemoveMember(member.user_id),
        icon: <UserX className="h-4 w-4" />,
        destructive: true,
      })
    }

    return options
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border">
            <th className="text-left p-3 font-medium text-surface-500">Member</th>
            <th className="text-left p-3 font-medium text-surface-500">Role</th>
            <th className="text-left p-3 font-medium text-surface-500">Joined</th>
            <th className="text-right p-3 font-medium text-surface-500">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {members.map((member) => {
            const roleOptions = getRoleOptions(member)
            return (
              <tr key={member.id} className="hover:bg-surface-50 dark:hover:bg-surface-800/50">
                <td className="p-3">
                  <div className="flex items-center gap-3">
                    <Avatar src={member.user_avatar_url} name={member.user_full_name} size="sm" />
                    <div>
                      <p className="font-medium">{member.user_full_name}</p>
                      <p className="text-sm text-surface-500">{member.user_email}</p>
                    </div>
                  </div>
                </td>
                <td className="p-3">
                  <Badge variant="outline" className={getRoleColor(member.role)}>
                    {member.role.charAt(0).toUpperCase() + member.role.slice(1)}
                  </Badge>
                </td>
                <td className="p-3 text-sm text-surface-500">
                  {new Date(member.joined_at).toLocaleDateString()}
                </td>
                <td className="p-3 text-right">
                  {roleOptions.length > 0 && (
                    <Dropdown
                      trigger={
                        <button
                          className="p-1 rounded hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                          aria-label={`Manage ${member.user_full_name}`}
                        >
                          <MoreHorizontal className="h-5 w-5 text-surface-500" />
                        </button>
                      }
                      items={roleOptions}
                    />
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
