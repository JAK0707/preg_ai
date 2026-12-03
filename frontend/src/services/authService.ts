import type { AuthResponse, User } from '@/types'
import { MOCK_API_ENABLED } from '@/constants'
import { apiClient } from './api'
import { mockAuthService } from './mock/mockAuthService'

const MOCK_DEMO_EMAILS = new Set([
  'admin@pregai.demo',
  'clinician@pregai.demo',
  'researcher@pregai.demo',
])

// Domain service: components/hooks call THIS, never fetch() or apiClient directly.
// VITE_ENABLE_MOCK_API toggles the generic service path; built-in demo accounts
// keep their demo auth flow because the backend has no generic /auth endpoints.
export const authService = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const normalizedEmail = email.toLowerCase()
    if (normalizedEmail === 'demo@pregai.demo') {
      return apiClient.post<AuthResponse>('/demo/auth/login', { email, password })
    }
    if (MOCK_API_ENABLED || MOCK_DEMO_EMAILS.has(normalizedEmail)) return mockAuthService.login(email, password)
    return apiClient.post<AuthResponse>('/auth/login', { email, password })
  },
  async me(token: string): Promise<User> {
    if (token.startsWith('pregai-demo-')) return apiClient.get<User>('/demo/auth/me')
    if (MOCK_API_ENABLED || token.startsWith('demo-token-')) return mockAuthService.me(token)
    return apiClient.get<User>('/auth/me')
  },
  async logout(): Promise<void> {
    const token = localStorage.getItem('pregai_token')
    if (token?.startsWith('pregai-demo-')) return apiClient.post<void>('/demo/auth/logout')
    if (MOCK_API_ENABLED || token?.startsWith('demo-token-')) return mockAuthService.logout()
    return apiClient.post<void>('/auth/logout')
  },
}
