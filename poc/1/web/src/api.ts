// Client of the shared contract (shared/openapi.yaml)
export interface Workflow {
  id: string;
  name: string;
  enabled: boolean;
  created_at: string;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

async function request<T>(path: string, options: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.detail ?? `HTTP ${response.status}`);
  return data as T;
}

export const api = {
  register: (username: string, email: string, password: string) =>
    request<{ id: string; username: string; token: string }>("/api/auth/register", {
      method: "POST",
      body: { username, email, password },
    }),
  login: (username: string, password: string) =>
    request<{ token: string }>("/api/auth/login", { method: "POST", body: { username, password } }),
  listWorkflows: (token: string) => request<Workflow[]>("/api/workflows", { token }),
  createWorkflow: (token: string, name: string) =>
    request<Workflow>("/api/workflows", { method: "POST", body: { name }, token }),
  setEnabled: (token: string, id: string, enabled: boolean) =>
    request<{ id: string; enabled: boolean }>(`/api/workflows/${id}/enabled`, {
      method: "PATCH",
      body: { enabled },
      token,
    }),
};
