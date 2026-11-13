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

export interface CreateUserInput {
  email: string
  password?: string
  name?: string
  username?: string
}

export interface ResetPasswordInput {
  email: string
  newPassword: string
}
