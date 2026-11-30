// Client of the shared contract (shared/openapi.yaml), with a configurable server address.
// With CapacitorHttp enabled, fetch() goes through the native HTTP stack on Android.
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

export function createApi(baseUrl: string) {
  async function request<T>(path: string, options: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(response.status, data.detail ?? `HTTP ${response.status}`);
    return data as T;
  }

  return {
    // Any HTTP answer from the API (even 401) proves the address points to the server
    async ping(): Promise<void> {
      try {
        await request("/api/workflows");
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) throw error;
      }
    },
    register: (username: string, email: string, password: string) =>
      request<{ token: string }>("/api/auth/register", { method: "POST", body: { username, email, password } }),
    login: (username: string, password: string) =>
      request<{ token: string }>("/api/auth/login", { method: "POST", body: { username, password } }),
    listWorkflows: (token: string) => request<Workflow[]>("/api/workflows", { token }),
    setEnabled: (token: string, id: string, enabled: boolean) =>
      request<{ id: string; enabled: boolean }>(`/api/workflows/${id}/enabled`, {
        method: "PATCH",
        body: { enabled },
        token,
      }),
  };
}
