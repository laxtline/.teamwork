'use client'

import { Suspense, useState } from 'react'
import { useSession } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTheme } from 'next-themes'
import { authApi } from '@/lib/api'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { Textarea } from '@/components/ui/Textarea'
import {
  Loader2,
  User,
  Shield,
  Key,
  Palette,
  Globe,
  Moon,
  Sun,
  Monitor,
  Save,
  MessageSquare,
  Calendar,
} from 'lucide-react'
import { useUIStore } from '@/store/uiStore'
import { cn } from '@/lib/utils'

const tabs = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'appearance', label: 'Appearance', icon: Palette },
] as const


function SettingsContent() {
  const { data: session, update: updateSession } = useSession()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const { theme, setTheme } = useTheme()
  const addToast = useUIStore((state) => state.addToast)

  const router = useRouter()
  const activeTab = tabs.find((tab) => tab.id === searchParams.get('tab'))?.id ?? 'profile'
  const [isSavingProfile, setIsSavingProfile] = useState(false)

  // Load the full profile here for fields the session doesn't carry.
  const { data: me, isLoading: isLoadingProfile } = useQuery({
    queryKey: ['me'],
    queryFn: authApi.me,
  })

  const [draft, setProfile] = useState<{ full_name: string; email: string; bio: string; avatar_url: string } | null>(null)
  const profile = draft ?? {
    full_name: me?.user.full_name ?? '',
    email: me?.user.email ?? '',
    bio: me?.user.bio ?? '',
    avatar_url: me?.user.avatar_url ?? '',
  }

  const [passwords, setPasswords] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  })



  const updateProfileMutation = useMutation({
    mutationFn: authApi.updateProfile,
    onSuccess: async (user) => {
      queryClient.setQueryData(['me'], (current: typeof me) =>
        current ? { ...current, user: { ...current.user, ...user } } : current
      )
      setProfile(null)
      // Refresh the session so the navbar shows the new name and photo.
      await updateSession({
        full_name: user.full_name,
        avatar_url: user.avatar_url,
        bio: user.bio,
      })
      addToast({ type: 'success', message: 'Profile updated' })
    },
    onError: (error: any) => {
      addToast({
        type: 'error',
        message: error?.response?.data?.detail || 'Could not update your profile',
      })
    },
  })

  const changePasswordMutation = useMutation({
    mutationFn: authApi.changePassword,
    onSuccess: () => {
      setPasswords({ current_password: '', new_password: '', confirm_password: '' })
      addToast({ type: 'success', message: 'Password changed' })
    },
    onError: (error: any) => {
      addToast({
        type: 'error',
        message: error?.response?.data?.detail || 'Could not change your password',
      })
    },
  })

  const themeMutation = useMutation({
    mutationFn: authApi.updateProfile,
    onError: () => {
      addToast({ type: 'error', message: 'Could not save your theme preference' })
    },
  })

  const handleThemeChange = (next: 'light' | 'dark' | 'system') => {
    // Apply the theme immediately so saving it doesn't delay the UI.
    setTheme(next)
    queryClient.setQueryData(['me'], (current: typeof me) =>
      current ? { ...current, user: { ...current.user, theme: next } } : current
    )
    themeMutation.mutate({ theme: next })
  }

  const handleProfileSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!profile.full_name.trim()) {
      addToast({ type: 'error', message: 'Your name cannot be empty' })
      return
    }
    setIsSavingProfile(true)
    try {
      await updateProfileMutation.mutateAsync({
        full_name: profile.full_name.trim(),
        bio: profile.bio,
        // Send an empty URL so the API removes the old avatar.
        avatar_url: profile.avatar_url.trim(),
      })
    } finally {
      setIsSavingProfile(false)
    }
  }

  const handlePasswordSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (passwords.new_password.length < 8) {
      addToast({ type: 'error', message: 'New password must be at least 8 characters' })
      return
    }
    if (passwords.new_password !== passwords.confirm_password) {
      addToast({ type: 'error', message: 'Passwords do not match' })
      return
    }
    await changePasswordMutation.mutateAsync({
      current_password: passwords.current_password,
      new_password: passwords.new_password,
    })
  }

  const connectedAccounts = new Set(me?.oauth_providers ?? [])

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Settings"
        description="Manage your account, preferences, and security settings"
      />

      <div className="flex flex-col gap-6 md:flex-row">
        <div className="md:w-48 md:flex-shrink-0">
          <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible" aria-label="Settings sections">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => router.replace('/settings?tab=' + tab.id, { scroll: false })}
                className={cn(
                  'flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  activeTab === tab.id
                    ? 'bg-primary-50 text-primary-600 dark:bg-primary-900/30 dark:text-primary-400'
                    : 'text-surface-600 hover:bg-surface-100 dark:text-surface-400 dark:hover:bg-surface-800'
                )}
                aria-current={activeTab === tab.id ? 'page' : undefined}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="min-w-0 flex-1 max-w-3xl">
          {activeTab === 'profile' && (
            <Card>
              <CardHeader>
                <CardTitle>Profile</CardTitle>
                <CardDescription>Update your personal information</CardDescription>
              </CardHeader>
              <CardContent>
                {isLoadingProfile ? (
                  <div className="flex items-center gap-2 py-8 text-surface-500">
                    <Loader2 className="h-5 w-5 animate-spin text-primary-600" />
                    Loading your profile...
                  </div>
                ) : (
                  <form onSubmit={handleProfileSubmit} className="space-y-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                      <Avatar
                        src={profile.avatar_url || null}
                        name={profile.full_name || session?.user?.full_name || undefined}
                        email={profile.email || session?.user?.email}
                        size="xl"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="font-medium">Profile picture</h4>
                        <p className="mb-2 text-sm text-surface-500">
                          Paste an image URL, or leave it empty to use Gravatar / your initials.
                        </p>
                        <Input
                          label="Avatar URL"
                          value={profile.avatar_url}
                          onChange={(event) =>
                            setProfile({ ...profile, avatar_url: event.target.value })
                          }
                          placeholder="https://example.com/avatar.png"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <Input
                        label="Full Name"
                        value={profile.full_name}
                        onChange={(event) =>
                          setProfile({ ...profile, full_name: event.target.value })
                        }
                        required
                      />
                      <Input label="Email" type="email" value={profile.email} disabled />
                    </div>

                    <div>
                      <label htmlFor="bio" className="label mb-1 block">
                        Bio
                      </label>
                      <Textarea
                        id="bio"
                        value={profile.bio}
                        maxLength={1000}
                        onChange={(event) => setProfile({ ...profile, bio: event.target.value })}
                        rows={3}
                        placeholder="Tell us about yourself..."
                      />
                    </div>

                    <div className="flex justify-end border-t border-border pt-4">
                      <Button type="submit" loading={isSavingProfile || updateProfileMutation.isPending}>
                        <Save className="mr-2 h-4 w-4" />
                        Save Changes
                      </Button>
                    </div>
                  </form>
                )}
              </CardContent>
            </Card>
          )}

          {activeTab === 'security' && (
            <Card>
              <CardHeader>
                <CardTitle>Security</CardTitle>
                <CardDescription>Manage your password and security settings</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handlePasswordSubmit} className="space-y-5">
                  <Input
                    label="Current Password"
                    type="password"
                    value={passwords.current_password}
                    onChange={(event) =>
                      setPasswords({ ...passwords, current_password: event.target.value })
                    }
                    placeholder="••••••••"
                    autoComplete="current-password"
                    required
                    showToggle
                  />
                  <Input
                    label="New Password"
                    type="password"
                    value={passwords.new_password}
                    onChange={(event) =>
                      setPasswords({ ...passwords, new_password: event.target.value })
                    }
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    required
                    showToggle
                  />
                  <Input
                    label="Confirm New Password"
                    type="password"
                    value={passwords.confirm_password}
                    onChange={(event) =>
                      setPasswords({ ...passwords, confirm_password: event.target.value })
                    }
                    placeholder="Repeat the new password"
                    autoComplete="new-password"
                    required
                    showToggle
                  />

                  <div className="flex justify-end border-t border-border pt-4">
                    <Button type="submit" loading={changePasswordMutation.isPending}>
                      <Key className="mr-2 h-4 w-4" />
                      Change Password
                    </Button>
                  </div>
                </form>

                <div className="mt-8 border-t border-border pt-6">
                  <h4 className="mb-1 font-medium">Connected Accounts</h4>
                  <p className="mb-4 text-sm text-surface-500">
                    Sign-in methods linked to {profile.email || 'this account'}.
                  </p>
                  <div className="space-y-3">
                    {[
                      { id: 'google', name: 'Google' },
                      { id: 'github', name: 'GitHub' },
                    ].map((account) => {
                      const connected = connectedAccounts.has(account.id)
                      return (
                        <div
                          key={account.id}
                          className="flex items-center justify-between rounded-lg bg-surface-50 p-3 dark:bg-surface-800/50"
                        >
                          <div className="flex items-center gap-3">
                            <Globe className="h-5 w-5 text-surface-500" />
                            <span className="font-medium">{account.name}</span>
                          </div>
                          <Badge variant={connected ? 'success' : 'secondary'}>
                            {connected ? 'Connected' : 'Not connected'}
                          </Badge>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {activeTab === 'appearance' && (
            <Card>
              <CardHeader>
                <CardTitle>Appearance</CardTitle>
                <CardDescription>Customize how TeamPulse looks</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h4 className="mb-1 font-medium">Theme</h4>
                  <p className="mb-4 text-sm text-surface-500">
                    System follows your operating system setting.
                  </p>
                  <div className="grid gap-4 sm:grid-cols-3">
                    {([
                      { value: 'light', label: 'Light', icon: Sun },
                      { value: 'dark', label: 'Dark', icon: Moon },
                      { value: 'system', label: 'System', icon: Monitor },
                    ] as const).map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => handleThemeChange(option.value)}
                        aria-pressed={theme === option.value}
                        className={cn(
                          'flex flex-col items-center gap-2 rounded-lg border-2 p-4 transition-all',
                          theme === option.value
                            ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                            : 'border-border hover:border-surface-300 dark:hover:border-surface-600'
                        )}
                      >
                        <option.icon
                          className={cn(
                            'h-6 w-6',
                            theme === option.value
                              ? 'text-primary-600 dark:text-primary-400'
                              : 'text-surface-500'
                          )}
                        />
                        <span className="font-medium">{option.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <p className="border-t border-border pt-4 text-sm text-surface-500">
                  Your choice is saved to your account and applies on every device you sign in from.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center p-10">
          <Loader2 className="h-6 w-6 animate-spin text-primary-600" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  )
}
