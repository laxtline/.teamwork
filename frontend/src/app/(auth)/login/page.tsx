'use client'

import { Suspense, useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Link from 'next/link'
import { getProviders, signIn } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
import { clearTokenCache, pingApi, waitForApiReady } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { Toaster } from '@/components/ui/Toaster'
import { Mail, Lock, Github, Chrome } from 'lucide-react'

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
})

type LoginFormData = z.infer<typeof loginSchema>

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestedPath = searchParams.get('callbackUrl')
  const callbackUrl = requestedPath && /^\/(?![/\\])/.test(requestedPath) ? requestedPath : '/dashboard'
  const [providers, setProviders] = useState<string[]>([])
  useEffect(() => {
    getProviders().then((configured) => setProviders(Object.keys(configured || {}))).catch(() => {})
  }, [])
  const error = searchParams.get('error')

  const [isLoading, setIsLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formNotice, setFormNotice] = useState<string | null>(null)

  // Start waking a sleeping API while the user is still typing.
  useEffect(() => {
    void pingApi(15_000)
  }, [])

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  })

  const handleSubmitForm = async (data: LoginFormData) => {
    setIsLoading(true)
    setFormError(null)
    setFormNotice(null)
    try {
      // The API sleeps when idle on the free tier; wait for it before spending a login attempt.
      const ready = await waitForApiReady({
        onWaiting: () =>
          setFormNotice(
            'The TeamPulse API is waking up from sleep. This can take up to a minute — sign-in will continue automatically.'
          ),
        onReady: () => setFormNotice(null),
      })
      if (!ready) {
        setFormError('The TeamPulse API is not responding right now. Please try again in a minute.')
        return
      }

      // Make the login request through NextAuth so the backend counts each attempt once.
      const result = await signIn('credentials', {
        email: data.email,
        password: data.password,
        redirect: false,
        callbackUrl,
      })

      if (result?.error) {
        if (result.code === 'rate_limited') {
          setFormError('Too many sign-in attempts. Please wait a few minutes and try again.')
        } else if (result.code === 'backend_unavailable') {
          setFormError('The TeamPulse API is still waking up. Please try again in a few seconds.')
        } else {
          setFormError('Invalid email or password')
        }
      } else {
        clearTokenCache()
        router.push(callbackUrl)
        router.refresh()
      }
    } catch (error) {
      setFormError('Could not sign in right now. Please try again.')
    } finally {
      setFormNotice(null)
      setIsLoading(false)
    }
  }

  const handleOAuthSignIn = (provider: 'google' | 'github') => {
    signIn(provider, { callbackUrl })
  }

  const oauthErrorMessages: Record<string, string> = {
    OAuthCallback:
      'The provider approved the sign-in but our API did not finish the handshake. It was probably waking up — try again in a few seconds.',
    OAuthSignin:
      'Could not start the sign-in with that provider. Check the OAuth app configuration and try again.',
    OAuthAccountNotLinked:
      'That email already has an account with a different sign-in method. Use the original method or email & password.',
    AccessDenied: 'The provider denied access. Approve the app to continue.',
    Configuration: 'Sign-in is misconfigured on this deployment.',
    Verification: 'That sign-in link has expired. Try again.',
    BackendOAuthFailed:
      'Signed in with the provider, but the API session could not be created. Try again in a few seconds.',
  }

  const errorMessage = formError
    ? formError
    : error === 'CredentialsSignin'
      ? 'Invalid email or password'
      : error
        ? oauthErrorMessages[error] || `Sign-in failed (${error}). Please try again.`
        : null

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 dark:bg-surface-950 p-4">
      <Toaster />
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
            <svg className="h-8 w-8 text-primary-600 dark:text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <CardTitle>Welcome back</CardTitle>
          <CardDescription>Sign in to your TeamPulse account</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3.5">
          {errorMessage && (
            <div className="p-3 rounded-md bg-red-50 text-red-600 text-sm dark:bg-red-900/20 dark:text-red-400">
              {errorMessage}
            </div>
          )}
          {!errorMessage && formNotice && (
            <div className="p-3 rounded-md bg-blue-50 text-blue-700 text-sm dark:bg-blue-900/20 dark:text-blue-300">
              {formNotice}
            </div>
          )}

          <form onSubmit={handleSubmit(handleSubmitForm)} className="space-y-3.5">
            <Input
              label="Email"
              type="email"
              placeholder="you@example.com"
              error={errors.email?.message}
              {...register('email')}
              leftIcon={<Mail className="h-4 w-4" />}
            />

            <Input
              label="Password"
              type="password"
              placeholder="••••••••"
              error={errors.password?.message}
              {...register('password')}
              leftIcon={<Lock className="h-4 w-4" />}
              showToggle
            />

            <Button type="submit" className="w-full" loading={isLoading}>
              Sign in
            </Button>
          </form>

          {(providers.includes('google') || providers.includes('github')) && (
            <div className="flex w-full gap-2">
              {providers.includes('google') && (
                <Button variant="outline" className="flex-1" onClick={() => handleOAuthSignIn('google')} disabled={isLoading}>
                  <Chrome className="mr-2 h-4 w-4" /> Google
                </Button>
              )}
              {providers.includes('github') && (
                <Button variant="outline" className="flex-1" onClick={() => handleOAuthSignIn('github')} disabled={isLoading}>
                  <Github className="mr-2 h-4 w-4" /> GitHub
                </Button>
              )}
            </div>
          )}

          <p className="text-center text-sm text-surface-600 dark:text-surface-400">
            Don&apos;t have an account?{' '}
            <Link href="/register" className="text-primary-600 hover:underline font-medium">
              Sign up
            </Link>
          </p>


        </CardContent>
      </Card>
    </div>
  )
}

// Next.js needs this Suspense boundary to prerender the login page.
export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-surface-50 dark:bg-surface-950 p-4">
          <p className="text-surface-500">Loading...</p>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
