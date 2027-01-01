// API client for the AREA server. The base URL is user-configurable (see settings).
import type { NodeType, ServiceSubscription, Workflow, WorkflowExecution } from '@area/shared';
import * as SecureStore from 'expo-secure-store';

import type { Preferences } from './preferences';

// 10.0.2.2 is the host machine as seen from the Android emulator.
const DEFAULT_BASE_URL = 'http://10.0.2.2:8000';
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

export interface User extends Preferences {
  id: number;
  email: string;
  username: string;
  date_joined: string;
  // False for an account created with Google or GitHub
  has_password: boolean;
}
export interface AuthResponse {
  token: string;
  user: User;
}

export class ApiError extends Error {
  // HTTP status, 0 when the server could not be reached (the message is then its address)
  status: number;
  // Messages of the server, in English: errorText() in i18n.ts gives the text to show
  messages: string[];

  constructor(messages: string[], status = 0) {
    super(messages.join(' '));
    this.name = 'ApiError';
    this.status = status;
    this.messages = messages;
  }
}

function authHeaders(token: string) {
  return { Authorization: ['Bearer', token].join(' ') };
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
  } catch {
    throw new ApiError([baseUrl]);
  } finally {
    clearTimeout(timeout);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Either { "detail": "..." }, or { "<field>": ["..."] } when a field is refused
    throw new ApiError(Object.values(data).flat().map(String), response.status);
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

// Deletes the token on the server, for every device of the user
export function logout(token: string) {
  return request<void>('/api/auth/logout', { method: 'POST', headers: authHeaders(token) });
}

export function register(email: string, username: string, password: string) {
  // No token: the user logs in once the address is confirmed
  return request<User>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, username, password }),
  });
}

// ----- Account and preferences -----
export function getMe(token: string) {
  return request<User>('/api/auth/me', { headers: authHeaders(token) });
}

export function updateSettings(token: string, values: Partial<Preferences> & { username?: string }) {
  return request<User>('/api/auth/me', {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(values),
  });
}

// The answer holds a new token: the one used for this request is revoked
export function changePassword(token: string, currentPassword: string, newPassword: string) {
  return request<AuthResponse>('/api/auth/password', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  });
}

export function changeEmail(token: string, email: string, password: string) {
  return request<void>('/api/auth/email', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ email, password }),
  });
}

// `confirmation`: the password, or the email of an account created with Google or GitHub
export function deleteAccount(token: string, confirmation: { password: string } | { email: string }) {
  return request<void>('/api/auth/delete', {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(confirmation),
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

// ----- Services the user connects to AREA -----
export function listNodeTypes(token: string) {
  return request<NodeType[]>('/api/node-types', { headers: authHeaders(token) });
}

export function listSubscriptions(token: string) {
  return request<ServiceSubscription[]>('/api/subscriptions', { headers: authHeaders(token) });
}

export function subscriptionAuthorize(token: string, service: string, redirectUri: string) {
  const query = new URLSearchParams({ redirect_uri: redirectUri }).toString();
  return request<{ authorization_url: string; state: string }>(
    `/api/subscriptions/${encodeURIComponent(service)}/authorize?${query}`,
    { headers: authHeaders(token) },
  );
}

export function subscriptionCallback(token: string, service: string, code: string, state: string) {
  return request<ServiceSubscription>(`/api/subscriptions/${encodeURIComponent(service)}/callback`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ code, state }),
  });
}

export function deleteSubscription(token: string, service: string) {
  return request<void>(`/api/subscriptions/${encodeURIComponent(service)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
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

export function deleteWorkflow(token: string, id: number) {
  return request<void>(`/api/workflows/${id}`, { method: 'DELETE', headers: authHeaders(token) });
}

export function listWorkflowExecutions(token: string, id: number) {
  return request<WorkflowExecution[]>(`/api/workflows/${id}/executions`, {
    headers: authHeaders(token),
  });
}
