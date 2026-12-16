'use client'

import { useEffect, useRef } from 'react'
import { useSession } from 'next-auth/react'
import { useTheme } from 'next-themes'
import { useQuery } from '@tanstack/react-query'
import { authApi } from '@/lib/api'

// Use the browser's saved theme while the account preference loads.
export function ThemeSync() {
  const { status } = useSession()
  const { setTheme } = useTheme()
  const applied = useRef(false)

  const { data } = useQuery({
    queryKey: ['me'],
    queryFn: authApi.me,
    enabled: status === 'authenticated',
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  useEffect(() => {
    if (applied.current || !data?.user) return
    applied.current = true
    if (data.user.theme) setTheme(data.user.theme)
  }, [data, setTheme])

  return null
}
