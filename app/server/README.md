# AREA server

Django application server and Celery worker, backed by PostgreSQL and Redis. Only the Django administration is available for now.

Run these commands from the **root of the repository**. They need a PostgreSQL database and a root `.env` file, see [CONTRIBUTING.md](../../.github/CONTRIBUTING.md#server-django).

| Command | What it does |
| --- | --- |
| `npm run server:install` | creates `app/server/.venv` and installs `requirements.txt` |
| `npm run server:migrate` | applies the migrations |
| `npm run server:superuser` | creates an administrator |
| `npm run server` | starts the server on http://localhost:8000 |
| `npm run server:test` | runs the tests (none yet) |

To start a worker by hand, with Redis on `localhost:6379`:

```bash
cd app/server
.venv/bin/celery -A config worker --loglevel=info
```

## Configuration

| Variable | Default | Role |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | none, required | Django secret key |
| `DJANGO_DEBUG` | `False` | debug mode, for local development only |
| `POSTGRES_DB`, `POSTGRES_USER` | `area_db`, `area_user` | database and user |
| `POSTGRES_PASSWORD` | empty | database password |
| `POSTGRES_HOST`, `POSTGRES_PORT` | `localhost`, `5432` | database address |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | accepted host names, separated by commas |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:4000` | web origins allowed to call the server |
| `CELERY_BROKER_URL` | `redis://localhost:6379/0` | Celery broker |