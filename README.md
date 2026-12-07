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
| `make e2e`     | End-to-end tests (Playwright, Docker)  |
| `make lint`    | Lint, type-check and format check      |
| `make build`   | Build the production image             |

Production-like stack: `docker compose up -d` (needs `.env`).

## Configuration

Every setting is an environment variable, validated at startup: the app refuses to start when one is missing or weak. Copy `.env.example` to `.env` and replace each placeholder.

| Variable                              | Meaning                                                                                       |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| `APP_URL`                             | Public address of the app, used in e-mail links                                               |
| `DATABASE_URL`, `POSTGRES_PASSWORD`   | PostgreSQL connection and its password                                                        |
| `AUTH_SECRET`                         | Random secret, 32 characters or more                                                          |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | Outgoing mail server and sender address                                                       |
| `SMTP_USER`, `SMTP_PASSWORD`          | Optional mail credentials                                                                     |
| `SMTP_ALLOW_PLAINTEXT`                | `true` only for a trusted internal relay. Mail otherwise requires TLS (port 465, or STARTTLS) |
| `TRUSTED_PROXY_HOPS`                  | Number of reverse proxies in front of the app (required)                                      |

### Reverse proxy

Run the app behind a reverse proxy that terminates TLS and **appends the client address to `X-Forwarded-For`**, then set `TRUSTED_PROXY_HOPS` to the number of proxies. The app counts from the right of that header to find the client IP for rate limiting, so a value the client sends itself is never trusted.

With `TRUSTED_PROXY_HOPS=0`, or a proxy that sends no header, per-IP throttling is off and only the per-account limits apply. A warning is logged once.

### First administrator

```sh
ADMIN_EMAIL=you@example.org ADMIN_NAME="Your Name" ADMIN_PASSWORD='a long passphrase' make create-admin
```

The command is refused once an administrator exists. Further users are invited from the Users page.

See `CONTRIBUTING.md` to contribute and `SECURITY.md` to report a vulnerability.
