# Contributing

Everything in the repository is written in English (code, comments, docs, commits). Only the files under `messages/` are translated.

## Setup

Docker, Docker Compose and Git are the only prerequisites. Run `make up`, then use the `make` targets listed in the README.

## Workflow

- Branch from `main`: `<type>/<issue>-<short-kebab-description>` (for example `feat/12-room-crud`).
- One branch, one purpose, one pull request. Keep it under about 400 changed lines.
- Update with `git pull --rebase origin main`. Never merge `main` into your branch.
- Commits follow Conventional Commits: `type(scope): subject`, signed off with `git commit -s` (Developer Certificate of Origin).
  - Types: feat, fix, docs, refactor, perf, test, build, ci, chore, security, deps.
  - Scopes: auth, users, rooms, bookings, notifications, ui, db, i18n, docker, ci, docs, config, deps, deps-dev (the last two are for the dependency bot).
- The pull request title follows the same format (it becomes the squashed commit).

## Quality gates

`make lint` and `make test` must pass. CI also runs duplication (`jscpd`), unused code (`knip`), spelling, ASCII and security scans.

## Proposing a feature

Open an issue first for anything larger than a small fix.
