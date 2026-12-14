// API client for the AREA server. The base URL is user-configurable (see settings).
import * as SecureStore from 'expo-secure-store';

// 10.0.2.2 is the host machine as seen from the Android emulator.
const DEFAULT_BASE_URL = 'http://192.168.0.139:8000';
const SERVER_KEY = 'area.server.url';
const TOKEN_KEY = 'area.auth.token';

let baseUrl = DEFAULT_BASE_URL;

function normalize(url: string) {
  return url.trim().replace(/\/+$/, '');
}

// ----- Server address (configurable by the user) -----
export function getServerUrl() {
  return baseUrl;
}
export function getDefaultServerUrl() {
  return DEFAULT_BASE_URL;
}
// Load the saved address at app start; falls back to the default.
export async function loadServerUrl() {
  const stored = await SecureStore.getItemAsync(SERVER_KEY);
  if (stored) {
    baseUrl = stored;
  }
  return baseUrl;
}
export async function setServerUrl(url: string) {
  const clean = normalize(url);
  await SecureStore.setItemAsync(SERVER_KEY, clean);
  baseUrl = clean;
  return clean;
}

// ----- Token storage -----
export async function saveToken(token: string) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}
export async function getToken() {
  return SecureStore.getItemAsync(TOKEN_KEY);
}
export async function clearToken() {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export interface User {
  id: string;
  email: string;
  username: string;
  date_joined: string;
}
export interface AuthResponse {
  token: string;
  user: User;
}

export interface WorkflowNode {
  name: string;
  kind: 'trigger' | 'condition' | 'reaction';
  service: string;
  action: string;
}
export interface Workflow {
  id: number;
  name: string;
  enabled: boolean;
  nodes: WorkflowNode[];
  updated_at: string;
}

export class ApiError extends Error {
  // HTTP status, 0 when the server could not be reached
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  // Abort after 10s so a hanging connection fails instead of spinning forever.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch (error) {
    const reason = error instanceof Error && error.name === 'AbortError' ? 'timed out' : 'unreachable';
    throw new ApiError(`Could not reach the server (${reason}) at ${baseUrl}.`);
  } finally {
    clearTimeout(timeout);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // The server returns errors as { "detail": "..." }
    throw new ApiError(data.detail ?? `Server error (${response.status}).`, response.status);
  }
  return data as T;
}

// Lightweight reachability check for the settings screen: any HTTP answer means reachable.
export async function pingServer(url: string): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${normalize(url)}/api/docs`, { signal: controller.signal });
    return res.status > 0;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export function login(email: string, password: string) {
  return request<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function register(email: string, username: string, password: string) {
  return request<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, username, password }),
  });
}

// Step 1 of the OAuth login: ask the server for the provider URL.
export function oauthAuthorize(provider: 'google' | 'github', redirectUri: string) {
  const query = new URLSearchParams({ redirect_uri: redirectUri }).toString();
  return request<{ authorization_url: string; state: string }>(
    `/api/auth/oauth/${provider}/authorize?${query}`,
  );
}

// Step 3 of the OAuth login: exchange the code for a token.
export function oauthCallback(provider: 'google' | 'github', code: string, state: string) {
  return request<AuthResponse>(`/api/auth/oauth/${provider}/callback`, {
    method: 'POST',
    body: JSON.stringify({ code, state }),
  });
}

// ----- Workflows (built on the web, the app lists them and turns them on or off) -----
export function listWorkflows(token: string) {
  return request<Workflow[]>('/api/workflows', { headers: authHeaders(token) });
}

export function setWorkflowEnabled(token: string, id: number, enabled: boolean) {
  return request<Workflow>(`/api/workflows/${id}`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify({ enabled }),
  });
}
