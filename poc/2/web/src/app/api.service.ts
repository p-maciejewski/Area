import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";

// Client of the shared contract (shared/openapi.yaml)
export interface Workflow {
  id: string;
  name: string;
  enabled: boolean;
  created_at: string;
}

const BASE_URL = "http://localhost:8000";

@Injectable({ providedIn: "root" })
export class ApiService {
  private readonly http = inject(HttpClient);

  private auth(token: string) {
    return { headers: { Authorization: `Bearer ${token}` } };
  }

  register(username: string, email: string, password: string) {
    return firstValueFrom(
      this.http.post<{ token: string }>(`${BASE_URL}/api/auth/register`, { username, email, password }),
    );
  }

  login(username: string, password: string) {
    return firstValueFrom(this.http.post<{ token: string }>(`${BASE_URL}/api/auth/login`, { username, password }));
  }

  listWorkflows(token: string) {
    return firstValueFrom(this.http.get<Workflow[]>(`${BASE_URL}/api/workflows`, this.auth(token)));
  }

  createWorkflow(token: string, name: string) {
    return firstValueFrom(this.http.post<Workflow>(`${BASE_URL}/api/workflows`, { name }, this.auth(token)));
  }

  setEnabled(token: string, id: string, enabled: boolean) {
    return firstValueFrom(
      this.http.patch<{ id: string; enabled: boolean }>(
        `${BASE_URL}/api/workflows/${id}/enabled`,
        { enabled },
        this.auth(token),
      ),
    );
  }
}

// The contract returns errors as {"detail": "..."}; anything else is a network problem
export function errorDetail(error: unknown): string | null {
  return error instanceof HttpErrorResponse && typeof error.error?.detail === "string" ? error.error.detail : null;
}
