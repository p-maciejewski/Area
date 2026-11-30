// End-to-end check of the shared contract against a running server.
// Usage: node shared/check_api.mjs http://localhost:8000
const baseUrl = process.argv[2] ?? "http://localhost:8000";
let failures = 0;

async function call(method, path, { body, token } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(baseUrl + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

function check(label, condition, details) {
  if (condition) {
    console.log(`ok    ${label}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${label}`, details ?? "");
  }
}

const username = `user${Date.now()}`;
const password = "LongEnough123!";

const registered = await call("POST", "/api/auth/register", { body: { username, email: `${username}@example.com`, password } });
check("register returns 201 with id, username and token", registered.status === 201 && registered.data?.token && registered.data?.id && registered.data?.username === username, registered);

const duplicate = await call("POST", "/api/auth/register", { body: { username, password } });
check("register with a taken username returns 400 with detail", duplicate.status === 400 && typeof duplicate.data?.detail === "string", duplicate);

const badLogin = await call("POST", "/api/auth/login", { body: { username, password: "wrong-password" } });
check("login with a wrong password returns 401 with detail", badLogin.status === 401 && typeof badLogin.data?.detail === "string", badLogin);

const login = await call("POST", "/api/auth/login", { body: { username, password } });
check("login returns 200 with a token", login.status === 200 && typeof login.data?.token === "string", login);
const token = login.data?.token;

const anonymous = await call("GET", "/api/workflows");
check("workflows without a token return 401", anonymous.status === 401, anonymous);

const empty = await call("GET", "/api/workflows", { token });
check("a new user has no workflow", empty.status === 200 && Array.isArray(empty.data) && empty.data.length === 0, empty);

const invalid = await call("POST", "/api/workflows", { body: { name: "" }, token });
check("creating a workflow without a name returns 400", invalid.status === 400 && typeof invalid.data?.detail === "string", invalid);

const created = await call("POST", "/api/workflows", { body: { name: "Notify on new issue" }, token });
const workflow = created.data;
check("create returns 201 with id, name, enabled and created_at", created.status === 201 && workflow?.id && workflow?.name === "Notify on new issue" && workflow?.enabled === true && workflow?.created_at, created);

const listed = await call("GET", "/api/workflows", { token });
check("the new workflow is listed", listed.status === 200 && listed.data?.length === 1 && listed.data[0].id === workflow?.id, listed);

const disabled = await call("PATCH", `/api/workflows/${workflow?.id}/enabled`, { body: { enabled: false }, token });
check("disable returns 200 with enabled=false", disabled.status === 200 && disabled.data?.enabled === false && String(disabled.data?.id) === String(workflow?.id), disabled);

const relisted = await call("GET", "/api/workflows", { token });
check("the workflow stays disabled", relisted.data?.[0]?.enabled === false, relisted);

const other = await call("POST", "/api/auth/register", { body: { username: `${username}b`, password } });
const foreign = await call("PATCH", `/api/workflows/${workflow?.id}/enabled`, { body: { enabled: true }, token: other.data?.token });
check("another user cannot change the workflow (404)", foreign.status === 404, foreign);

console.log(failures === 0 ? `\nOK: all checks passed on ${baseUrl}` : `\n${failures} check(s) failed on ${baseUrl}`);
process.exit(failures === 0 ? 0 : 1);
