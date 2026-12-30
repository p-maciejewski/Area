# AREA web client

React, Vite, Tailwind CSS v4. Login (email, Google, GitHub), service subscriptions, and the workflow builder. API calls go through `@area/shared`.

The server must be running: `npm start`.

| Command (from the root) | What it does |
| --- | --- |
| `npm run web` | development server on http://localhost:4000. Run `docker compose stop web` first: both use this port |
| `npm run web:prod` | production build and preview on http://localhost:4173 |
| `npm run build -w app/web` / `lint -w app/web` | type check and build / ESLint |

The server address is `VITE_API_URL` (`http://localhost:8000` by default), fixed at build time and visible in the browser: never put a secret in a `VITE_` variable. The preview port 4173 must be added to `CORS_ALLOWED_ORIGINS` to call the server.