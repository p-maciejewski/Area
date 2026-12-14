import { createApiClient } from '@area/shared'

export const api = createApiClient(
  import.meta.env.VITE_API_URL || 'http://localhost:8000',
)

export const TOKEN_KEY = 'area-api-token'
