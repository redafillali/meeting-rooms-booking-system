DC := docker compose -f docker-compose.yml -f docker-compose.dev.yml

.PHONY: up down reset migrate seed test e2e lint shell psql build create-admin

up: .env
	$(DC) up -d --build

down:
	$(DC) down

reset:
	$(DC) down -v

migrate:
	$(DC) run --rm app pnpm db:migrate

seed:
	$(DC) run --rm app pnpm db:seed

test:
	$(DC) run --rm app pnpm test

e2e: .env
	$(DC) --profile e2e up -d --build --wait app-e2e
	$(DC) --profile e2e run --rm --build e2e

lint:
	$(DC) run --rm app sh -c "pnpm lint && pnpm typecheck && pnpm format:check"

shell:
	$(DC) exec app sh

psql:
	$(DC) exec db psql -U creno creno

build:
	docker build --target runner -t creno:local .

.env:
	cp .env.example .env
	@echo "Created .env from .env.example: replace the placeholders."

# usage: ADMIN_EMAIL=a@b.c ADMIN_NAME="Ada" ADMIN_PASSWORD='long passphrase' make create-admin
create-admin:
	$(DC) run --rm -e ADMIN_EMAIL -e ADMIN_NAME -e ADMIN_PASSWORD app pnpm db:create-admin
