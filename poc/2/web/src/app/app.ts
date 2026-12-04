import { Component, computed, effect, inject, signal } from "@angular/core";
import { ApiService, errorDetail, Workflow } from "./api.service";
import { Locale, messages } from "./i18n";

@Component({
  selector: "app-root",
  templateUrl: "./app.html",
  styleUrl: "./app.css",
})
export class App {
  private readonly api = inject(ApiService);

  protected readonly locale = signal<Locale>("en");
  protected readonly t = computed(() => messages[this.locale()]);
  protected readonly token = signal<string | null>(null);
  protected readonly mode = signal<"login" | "register">("login");
  protected readonly username = signal("");
  protected readonly email = signal("");
  protected readonly password = signal("");
  protected readonly workflowName = signal("");
  protected readonly workflows = signal<Workflow[]>([]);
  protected readonly error = signal("");

  constructor() {
    // Keep the page language in sync for screen readers
    effect(() => {
      document.documentElement.lang = this.locale();
    });
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  private fail(error: unknown) {
    this.error.set(errorDetail(error) ?? this.t().networkError);
  }

  protected async authenticate(event: Event) {
    event.preventDefault();
    this.error.set("");
    try {
      const result =
        this.mode() === "login"
          ? await this.api.login(this.username(), this.password())
          : await this.api.register(this.username(), this.email(), this.password());
      this.token.set(result.token);
      this.workflows.set(await this.api.listWorkflows(result.token));
    } catch (error) {
      this.fail(error);
    }
  }

  protected async create(event: Event) {
    event.preventDefault();
    this.error.set("");
    try {
      const workflow = await this.api.createWorkflow(this.token()!, this.workflowName());
      this.workflows.update((list) => [...list, workflow]);
      this.workflowName.set("");
    } catch (error) {
      this.fail(error);
    }
  }

  protected async toggle(workflow: Workflow) {
    try {
      const result = await this.api.setEnabled(this.token()!, workflow.id, !workflow.enabled);
      this.workflows.update((list) => list.map((w) => (w.id === result.id ? { ...w, enabled: result.enabled } : w)));
    } catch (error) {
      this.fail(error);
    }
  }

  protected logout() {
    this.token.set(null);
    this.workflows.set([]);
  }
}
