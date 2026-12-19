'use client'

import { SessionProvider } from 'next-auth/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from 'next-themes'
import { ReactNode, useEffect, useState } from 'react'
import { ThemeSync } from '@/components/layout/ThemeSync'
import { pingApi } from '@/lib/api'

export function Providers({ children }: { children: ReactNode }) {
  // Wake the free-tier API as soon as any page loads, before the first API call.
  useEffect(() => {
    void pingApi(15_000)
  }, [])

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  )

  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <ThemeSync />
        </ThemeProvider>
      </QueryClientProvider>
    </SessionProvider>
  )
}