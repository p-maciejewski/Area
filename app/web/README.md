# AREA web client

React, Vite and Tailwind CSS v4. The page is still the Vite template. It already calls the server through `@area/shared`, but the server has no API route yet, so an `API error` in the browser console is expected.

Run these commands from the **root of the repository**, after `npm install`:

| Command | What it does |
| --- | --- |
| `npm run web` | development server on http://localhost:4000 |
| `npm run web:prod` | production build, then preview on http://localhost:4173 |
| `npm run build -w app/web` | type check and production build into `app/web/dist` |
| `npm run lint -w app/web` | ESLint |

The server address comes from `VITE_API_URL`, `http://localhost:8000` by default. It is fixed at build time and visible in the browser: never put a secret in a `VITE_` variable.

The server only accepts browser requests from port 4000 by default, so the preview on port 4173 cannot call it unless that origin is added to `CORS_ALLOWED_ORIGINS`.