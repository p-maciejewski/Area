import { FormEvent, useEffect, useState } from "react";
import { api, ApiError, Workflow } from "./api";
import { Locale, messages, Messages } from "./i18n";

function errorMessage(error: unknown, t: Messages): string {
  return error instanceof ApiError ? error.message : t.networkError;
}

function AuthForm({ t, onToken }: { t: Messages; onToken: (token: string) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const result =
        mode === "login" ? await api.login(username, password) : await api.register(username, email, password);
      onToken(result.token);
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  return (
    <form onSubmit={submit} aria-labelledby="auth-title">
      <h2 id="auth-title">{mode === "login" ? t.login : t.register}</h2>
      <label htmlFor="username">{t.username}</label>
      <input id="username" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} />
      {mode === "register" && (
        <>
          <label htmlFor="email">{t.email}</label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </>
      )}
      <label htmlFor="password">{t.password}</label>
      <input
        id="password"
        type="password"
        autoComplete={mode === "login" ? "current-password" : "new-password"}
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error && <p role="alert" className="error">{error}</p>}
      <button type="submit">{mode === "login" ? t.login : t.register}</button>
      <button type="button" className="link" onClick={() => setMode(mode === "login" ? "register" : "login")}>
        {mode === "login" ? t.switchToRegister : t.switchToLogin}
      </button>
    </form>
  );
}

function Workflows({ t, token, onLogout }: { t: Messages; token: string; onLogout: () => void }) {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api.listWorkflows(token).then(setWorkflows).catch((err) => setError(errorMessage(err, t)));
  }, [token, t]);

  async function create(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const workflow = await api.createWorkflow(token, name);
      setWorkflows([...workflows, workflow]);
      setName("");
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  async function toggle(workflow: Workflow) {
    try {
      const result = await api.setEnabled(token, workflow.id, !workflow.enabled);
      setWorkflows(workflows.map((w) => (w.id === result.id ? { ...w, enabled: result.enabled } : w)));
    } catch (err) {
      setError(errorMessage(err, t));
    }
  }

  return (
    <section aria-labelledby="workflows-title">
      <h2 id="workflows-title">{t.workflows}</h2>
      <form onSubmit={create}>
        <label htmlFor="workflow-name">{t.newWorkflow}</label>
        <input id="workflow-name" required value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit">{t.create}</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      {workflows.length === 0 ? (
        <p>{t.noWorkflows}</p>
      ) : (
        <ul>
          {workflows.map((workflow) => (
            <li key={workflow.id}>
              <span>{workflow.name}</span> <span>({workflow.enabled ? t.enabled : t.disabled})</span>{" "}
              <button type="button" aria-pressed={workflow.enabled} onClick={() => toggle(workflow)}>
                {workflow.enabled ? t.disable : t.enable}
                <span className="visually-hidden"> {workflow.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onLogout}>{t.logout}</button>
    </section>
  );
}

export function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [token, setToken] = useState<string | null>(null);
  const t = messages[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <main>
      <header>
        <h1>{t.title}</h1>
        <label htmlFor="language">{t.language}</label>
        <select id="language" value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
          <option value="en">English</option>
          <option value="fr">Français</option>
        </select>
      </header>
      {token ? <Workflows t={t} token={token} onLogout={() => setToken(null)} /> : <AuthForm t={t} onToken={setToken} />}
    </main>
  );
}
