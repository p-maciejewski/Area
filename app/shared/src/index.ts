export type NodeKind = 'trigger' | 'condition' | 'reaction'

export interface User {
  id: number
  email: string
  username: string
}

export interface AuthResponse {
  token: string
  user: User
}

export interface NodeType {
  service: string
  action: string
  kind: NodeKind
  description: string
  parameters: Record<string, string>
  publishes: Record<string, string>
  needs_subscription: boolean
}

export interface WorkflowNode {
  name: string
  kind: NodeKind
  service: string
  action: string
  parameters: Record<string, string>
}

export interface WorkflowNodeInput {
  name: string
  service: string
  action: string
  parameters: Record<string, string>
}

export interface WorkflowEdge {
  source: string
  target: string
  branch: '' | 'true' | 'false'
}

export interface Workflow {
  id: number
  name: string
  enabled: boolean
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  created_at: string
  updated_at: string
}

export interface WorkflowInput {
  name: string
  enabled: boolean
  nodes: WorkflowNodeInput[]
  edges: WorkflowEdge[]
}

export interface ExecutionStep {
  position: number
  node_name: string
  status: string
  inputs: Record<string, unknown>
  outputs: Record<string, unknown>
  error: string | null
  started_at: string | null
  finished_at: string | null
}

export interface WorkflowExecution {
  id: number
  status: string
  started_at: string | null
  finished_at: string | null
  steps: ExecutionStep[]
}

export interface ServiceSubscription {
  service: string
  scope: string
  expires_at: string | null
  created_at: string
  updated_at: string
}

export interface OAuthAuthorization {
  authorization_url: string
  state: string
}

export class ApiError extends Error {
  public readonly status: number

  constructor(
    status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function errorMessage(data: unknown, status: number): string {
  if (typeof data === 'string') return data
  if (Array.isArray(data)) return data.map(String).join(' ')
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    if (typeof record.detail === 'string') return record.detail
    const nonFieldErrors = record.non_field_errors
    if (typeof nonFieldErrors === 'string') return nonFieldErrors
    if (Array.isArray(nonFieldErrors)) return nonFieldErrors.map(String).join('\n')
    return Object.entries(record)
      .map(([field, value]) => {
        const messages = Array.isArray(value) ? value.map(String).join(' ') : String(value)
        return `${field}: ${messages}`
      })
      .join(' ')
  }
  return `Request failed with status ${status}`
}

export function createApiClient(baseUrl: string) {
  let end = baseUrl.length
  while (baseUrl[end - 1] === '/') end--
  const origin = baseUrl.slice(0, end)

  async function request<T>(
    path: string,
    options: { method?: string; body?: unknown; token?: string } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {}
    if (options.body !== undefined) headers['Content-Type'] = 'application/json'
    if (options.token) headers.Authorization = `Bearer ${options.token}`

    let response: Response
    try {
      response = await fetch(`${origin}${path}`, {
        method: options.method ?? 'GET',
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      })
    } catch {
      throw new ApiError(0, 'Impossible de joindre le serveur. Vérifie son adresse et réessaie.')
    }

    const text = await response.text()
    let data: unknown
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        if (response.ok) {
          throw new ApiError(response.status, 'Le serveur a renvoyé une réponse illisible.')
        }
        data = text
      }
    }
    if (!response.ok) throw new ApiError(response.status, errorMessage(data, response.status))
    return data as T
  }

  return {
    login: (email: string, password: string) =>
      request<AuthResponse>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      }),
    register: (email: string, username: string, password: string) =>
      request<AuthResponse>('/api/auth/register', {
        method: 'POST',
        body: { email, username, password },
      }),
    authorizeLogin: (provider: string, redirectUri: string) =>
      request<OAuthAuthorization>(
        `/api/auth/oauth/${encodeURIComponent(provider)}/authorize?${new URLSearchParams({ redirect_uri: redirectUri })}`,
      ),
    completeLogin: (provider: string, code: string, state: string) =>
      request<AuthResponse>(`/api/auth/oauth/${encodeURIComponent(provider)}/callback`, {
        method: 'POST',
        body: { code, state },
      }),
    logout: (token: string) =>
      request<void>('/api/auth/logout', { method: 'POST', token }),
    getMe: (token: string) => request<User>('/api/auth/me', { token }),
    listNodeTypes: (token: string) => request<NodeType[]>('/api/node-types', { token }),
    listWorkflows: (token: string) => request<Workflow[]>('/api/workflows', { token }),
    listWorkflowExecutions: (token: string, id: number) =>
      request<WorkflowExecution[]>(`/api/workflows/${id}/executions`, { token }),
    createWorkflow: (token: string, workflow: WorkflowInput) =>
      request<Workflow>('/api/workflows', { method: 'POST', body: workflow, token }),
    updateWorkflow: (token: string, id: number, patch: { enabled: boolean }) =>
      request<Workflow>(`/api/workflows/${id}`, { method: 'PATCH', body: patch, token }),
    deleteWorkflow: (token: string, id: number) =>
      request<void>(`/api/workflows/${id}`, { method: 'DELETE', token }),
    listSubscriptions: (token: string) =>
      request<ServiceSubscription[]>('/api/subscriptions', { token }),
    authorizeService: (token: string, service: string, redirectUri: string) =>
      request<OAuthAuthorization>(
        `/api/subscriptions/${encodeURIComponent(service)}/authorize?${new URLSearchParams({ redirect_uri: redirectUri })}`,
        { token },
      ),
    completeServiceAuthorization: (token: string, service: string, code: string, state: string) =>
      request<ServiceSubscription>(`/api/subscriptions/${encodeURIComponent(service)}/callback`, {
        method: 'POST',
        body: { code, state },
        token,
      }),
    disconnectService: (token: string, service: string) =>
      request<void>(`/api/subscriptions/${encodeURIComponent(service)}`, {
        method: 'DELETE',
        token,
      }),
  }
}
