export interface HealthResponse {
  status: 'ok' | 'error'
  uptime: number
  timestamp: string
}

export interface AuthConfigResponse {
  mode: 'password' | 'full'
}

export interface UserResponse {
  id: string
  name: string
  email: string
  username: string | null
  image: string | null
  emailVerified: boolean
  createdAt: string
  updatedAt: string
}
