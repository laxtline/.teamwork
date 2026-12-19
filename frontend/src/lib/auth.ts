import NextAuth, { CredentialsSignin } from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import Google from 'next-auth/providers/google'
import GitHub from 'next-auth/providers/github'
import { JWT } from 'next-auth/jwt'

// Distinct codes so the login page does not blame the password when the API is asleep.
class BackendUnavailableSignin extends CredentialsSignin {
  code = 'backend_unavailable'
}

class RateLimitedSignin extends CredentialsSignin {
  code = 'rate_limited'
}

// From inside Docker, reach the backend at its internal service URL.
const API_URL = process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

function userIdFromAccessToken(token?: string): string | undefined {
  if (!token) return undefined
  try {
    const payload = token.split('.')[1]
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return typeof json.sub === 'string' ? json.sub : undefined
  } catch {
    return undefined
  }
}

function accessTokenExpiresAt(token?: string): number | null {
  if (!token) return null
  try {
    const payload = token.split('.')[1]
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return typeof json.exp === 'number' ? json.exp * 1000 : null
  } catch {
    return null
  }
}

async function fetchBackend(
  path: string,
  init: RequestInit,
  attempts = 2,
  timeoutMs = 25_000
): Promise<Response> {
  let lastError: unknown
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fetch(`${API_URL}${path}`, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Backend unreachable')
}

// Share one refresh request when multiple session reads need a new token.
const refreshesInFlight = new Map<string, Promise<JWT>>()

async function refreshAccessToken(token: JWT): Promise<JWT> {
  const key = typeof token.refreshToken === 'string' ? token.refreshToken : ''
  if (!key) return { ...token, error: 'RefreshAccessTokenError' }

  const running = refreshesInFlight.get(key)
  if (running) return running

  const request = (async (): Promise<JWT> => {
    try {
      const response = await fetchBackend('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: token.refreshToken }),
      }, 1, 10_000)

      if (!response.ok) {
        // Give the backend time to recover before retrying.
        const transient = response.status === 429 || response.status >= 500
        return {
          ...token,
          refreshFailedAt: Date.now(),
          error: transient ? token.error : 'RefreshAccessTokenError',
        }
      }

      const data = await response.json()
      return {
        ...token,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        refreshFailedAt: undefined,
        error: undefined,
      }
    } catch {
      return { ...token, refreshFailedAt: Date.now() }
    } finally {
      refreshesInFlight.delete(key)
    }
  })()

  refreshesInFlight.set(key, request)
  return request
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null

        const email = String(credentials.email)
        const password = String(credentials.password)

        let response: Response
        try {
          response = await fetchBackend('/api/v1/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          })
        } catch {
          throw new BackendUnavailableSignin()
        }

        if (response.status === 429) throw new RateLimitedSignin()
        if (response.status >= 500) throw new BackendUnavailableSignin()
        if (!response.ok) return null

        const data = await response.json()

        let profile: { full_name?: string; avatar_url?: string | null } = {}
        try {
          const meResponse = await fetchBackend('/api/v1/auth/me', {
            method: 'GET',
            headers: { Authorization: `Bearer ${data.access_token}` },
          })
          if (meResponse.ok) {
            const me = await meResponse.json()
            profile = me.user ?? {}
          }
        } catch {
          // Keep the user signed in if the optional profile lookup fails.
        }

        return {
          id: userIdFromAccessToken(data.access_token) || email,
          email,
          name: profile.full_name || email,
          image: profile.avatar_url || undefined,
          full_name: profile.full_name || email,
          avatar_url: profile.avatar_url || null,
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
        }
      },
    }),
    ...(process.env.OAUTH_BRIDGE_SECRET && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? [Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    })] : []),
    ...(process.env.OAUTH_BRIDGE_SECRET && process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET ? [GitHub({
      clientId: process.env.GITHUB_CLIENT_ID,
      clientSecret: process.env.GITHUB_CLIENT_SECRET,
      // Match the issuer GitHub sends in its OAuth callback.
      issuer: 'https://github.com/login/oauth',
    })] : []),
  ],
  callbacks: {
    async jwt({ token, user, account, trigger, session }) {
      if (user) {
        token.accessToken = user.accessToken
        token.refreshToken = user.refreshToken
        token.id = user.id
        token.full_name = user.full_name || user.name || token.name
        token.avatar_url = user.avatar_url ?? user.image ?? null
        token.name = token.full_name as string
        token.picture = token.avatar_url as string | null
      }

      if (trigger === 'update' && session) {
        if (typeof session.full_name === 'string' && session.full_name.trim()) {
          token.full_name = session.full_name
          token.name = session.full_name
        }
        if (session.avatar_url !== undefined) {
          token.avatar_url = session.avatar_url || null
          token.picture = session.avatar_url || null
        }
      }

      if (account?.provider === 'google' || account?.provider === 'github') {
        try {
          const response = await fetchBackend(`/api/v1/auth/oauth/${account.provider}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-OAuth-Bridge': process.env.OAUTH_BRIDGE_SECRET || '',
            },
            body: JSON.stringify({
              provider: account.provider,
              provider_user_id: account.providerAccountId,
              // Fall back to GitHub's noreply address when no email is available.
              email:
                user?.email ??
                token.email ??
                `${account.providerAccountId}@users.noreply.github.com`,
              full_name: user?.name || user?.email || 'TeamPulse User',
              avatar_url: user?.image ?? null,
            }),
          })

          if (response.ok) {
            const data = await response.json()
            token.accessToken = data.access_token
            token.refreshToken = data.refresh_token
            token.id = userIdFromAccessToken(data.access_token) ?? token.id
          } else {
            console.error('Backend OAuth exchange failed:', response.status)
            token.error = 'BackendOAuthFailed'
          }
        } catch {
          console.error('Backend OAuth exchange did not complete')
          token.error = 'BackendOAuthFailed'
        }
      }

      // Refresh before the token expires, with a short pause between failed attempts.
      const expiresAt = accessTokenExpiresAt(token.accessToken as string | undefined)
      const lastAttempt = typeof token.refreshFailedAt === 'number' ? token.refreshFailedAt : 0
      const backingOff = Date.now() - lastAttempt < 5_000
      if (expiresAt && Date.now() > expiresAt - 60_000 && !backingOff) {
        return refreshAccessToken(token)
      }

      return token
    },
    async session({ session, token }) {
      session.accessToken = token.accessToken as string
      session.user.id = token.id as string
      session.user.full_name = (token.full_name as string | undefined) ?? session.user.name ?? null
      session.user.avatar_url = (token.avatar_url as string | null | undefined) ?? null
      session.user.name = session.user.full_name
      session.user.image = session.user.avatar_url
      session.error = token.error as string | undefined
      return session
    },
  },
  events: {
    async signOut(message) {
      if (!('token' in message) || !message.token?.refreshToken) return
      try {
        await fetchBackend('/api/v1/auth/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: message.token.refreshToken }),
        }, 1, 2_000)
      } catch {
        console.warn('Backend logout did not complete')
      }
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60,
  },
  secret: process.env.NEXTAUTH_SECRET,
  logger: {
    error(error) {
      console.error('Auth.js error', error.name)
    },
    warn(code) {
      console.warn('Auth.js warning', code)
    },
    debug() {},
  },
  // Allow the proxy's forwarded host so Auth.js can build callback URLs.
  trustHost: true,
})
