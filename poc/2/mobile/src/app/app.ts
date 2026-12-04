import { Component, computed, effect, OnInit, signal } from "@angular/core";
import { Preferences } from "@capacitor/preferences";
import {
  IonApp,
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonTitle,
  IonToggle,
  IonToolbar,
} from "@ionic/angular";
import { ApiError, createApi, Workflow } from "./api";
import { Locale, messages } from "./i18n";

// Android emulator address of the host machine
const DEFAULT_SERVER = "http://10.0.2.2:8000";

@Component({
  selector: "app-root",
  templateUrl: "./app.html",
  imports: [IonApp, IonHeader, IonToolbar, IonTitle, IonContent, IonList, IonItem, IonInput, IonButton, IonToggle, IonLabel],
})
export class App implements OnInit {
  protected readonly locale = signal<Locale>("en");
  protected readonly t = computed(() => messages[this.locale()]);
  protected readonly serverUrl = signal(DEFAULT_SERVER);
  protected readonly token = signal<string | null>(null);
  protected readonly mode = signal<"login" | "register">("login");
  protected readonly username = signal("");
  protected readonly email = signal("");
  protected readonly password = signal("");
  protected readonly workflows = signal<Workflow[]>([]);
  protected readonly message = signal("");
  private readonly api = computed(() => createApi(this.serverUrl()));

  constructor() {
    effect(() => {
      document.documentElement.lang = this.locale();
    });
  }

  // Preferences is plain key-value storage: unlike Expo SecureStore, it is not encrypted
  async ngOnInit() {
    const server = await Preferences.get({ key: "serverUrl" });
    if (server.value) this.serverUrl.set(server.value);
    const token = await Preferences.get({ key: "token" });
    if (token.value) {
      this.token.set(token.value);
      await this.refresh();
    }
  }

  private fail(error: unknown) {
    this.message.set(error instanceof ApiError ? error.message : this.t().networkError);
  }

  protected async saveServer() {
    try {
      await this.api().ping();
      await Preferences.set({ key: "serverUrl", value: this.serverUrl() });
      this.message.set(this.t().serverOk);
    } catch (error) {
      this.fail(error);
    }
  }

  protected async authenticate() {
    try {
      const result =
        this.mode() === "login"
          ? await this.api().login(this.username(), this.password())
          : await this.api().register(this.username(), this.email(), this.password());
      await Preferences.set({ key: "token", value: result.token });
      this.token.set(result.token);
      this.password.set("");
      this.message.set("");
      await this.refresh();
    } catch (error) {
      this.fail(error);
    }
  }

  protected async refresh() {
    try {
      this.workflows.set(await this.api().listWorkflows(this.token()!));
    } catch (error) {
      this.fail(error);
    }
  }

  protected async toggle(workflow: Workflow, enabled: boolean) {
    try {
      const result = await this.api().setEnabled(this.token()!, workflow.id, enabled);
      this.workflows.update((list) => list.map((w) => (w.id === result.id ? { ...w, enabled: result.enabled } : w)));
    } catch (error) {
      this.fail(error);
    }
  }

  protected async logout() {
    await Preferences.remove({ key: "token" });
    this.token.set(null);
    this.workflows.set([]);
  }
}
