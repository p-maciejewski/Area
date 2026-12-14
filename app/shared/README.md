# AREA shared code

TypeScript package `@area/shared`, for the code used by both the web and the mobile clients. Only the web client imports it for now.

```ts
import { createApiClient, type Service } from "@area/shared";

const api = createApiClient("http://localhost:8000");
```

## Content

| Export | Role |
| --- | --- |
| `Service` | type of a service: `id`, `name`, `description` |
| `createApiClient(baseUrl)` | API client, with a single method for now: `getServices()` |

`getServices()` is a placeholder: it calls `baseUrl` itself, because the server has no API route yet.

## What goes here

- the types of the API;
- the API client;
- the translations of both clients;
- constants and validation functions that do not depend on the interface.

Do **not** put React components here: the web client uses HTML elements and the mobile client uses React Native ones. Do not read environment variables here either: each client passes its own server address to `createApiClient`.

## Development

The package is an npm workspace, installed by `npm install` at the **root of the repository**. There is no build step: the clients use `src/index.ts` directly. Export everything the clients need from this file.

Check the types from the root:

```bash
npx tsc -p app/shared
```