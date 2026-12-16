import 'next-auth'
import 'next-auth/jwt'

// Extend the Session and User types where Auth.js defines them.
declare module '@auth/core/types' {
  interface User {
    full_name?: string | null
    avatar_url?: string | null
    accessToken?: string
    refreshToken?: string
  }

  interface Session {
    accessToken?: string
    refreshToken?: string
    error?: string
    user: User & {
      id: string
      full_name?: string | null
      avatar_url?: string | null
    }
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    accessToken?: string
    refreshToken?: string
    error?: string
    full_name?: string | null
    avatar_url?: string | null
  }
}
