# Creno

Open source meeting room booking system. Licensed under AGPL-3.0.

Status: pre-release (v0.1 in development).

## Quick start (Docker)

Requirements: Docker, Docker Compose, Git. No local Node.js or PostgreSQL needed.

```sh
git clone <repository-url> creno && cd creno
make up        # creates .env from .env.example: replace the placeholders
```

The app is served on http://localhost:3000 and outgoing e-mail is caught by Mailpit on http://localhost:8025.

| Command        | Action                                 |
| -------------- | -------------------------------------- |
| `make up`      | Start the development stack            |
| `make down`    | Stop it (`make reset` also drops data) |
| `make migrate` | Apply database migrations              |
| `make seed`    | Load demo data                         |
| `make test`    | Unit and integration tests             |
| `make lint`    | Lint, type-check and format check      |
| `make build`   | Build the production image             |

Production-like stack: `docker compose up -d` (needs `.env`).

See `CONTRIBUTING.md` to contribute and `SECURITY.md` to report a vulnerability.
