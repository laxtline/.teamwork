import { useSession, signIn, signOut } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useCallback } from 'react'
import { clearTokenCache } from '@/lib/api'

export function useAuth() {
  const { data: session, status } = useSession()
  const router = useRouter()

  const login = useCallback(
    (provider?: 'credentials' | 'google' | 'github', email?: string, password?: string) => {
      if (provider === 'credentials') {
        return signIn('credentials', {
          email,
          password,
          redirect: false,
          callbackUrl: '/dashboard',
        })
      }
      return signIn(provider, { callbackUrl: '/dashboard' })
    },
    []
  )

  const logout = useCallback(async () => {
    clearTokenCache()

    await signOut({ redirect: false })
    router.replace('/login')
    router.refresh()

  }, [router])

  return {
    user: session?.user,
    accessToken: session?.accessToken,
    isLoading: status === 'loading',
    isAuthenticated: status === 'authenticated',
    login,
    logout,
  }
}
