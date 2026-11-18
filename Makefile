.PHONY: dev dev-backend dev-frontend dev-scheduler dev-worker build build-backend build-frontend
.PHONY: typecheck typecheck-backend typecheck-frontend
.PHONY: test test-backend test-frontend lint lint-backend lint-frontend lint-fix
.PHONY: format format-check check install
.PHONY: db-migrate db-seed db-seed-mock db-reset
.PHONY: s3-up s3-down

dev:
	@(trap 'kill 0' SIGINT; make dev-backend & make dev-frontend & make dev-scheduler & make dev-worker & wait)

dev-backend:
	pnpm --filter meeatwork-backend run dev

dev-frontend:
	pnpm --filter meeatwork-frontend run dev

dev-scheduler:
	pnpm --filter meeatwork-backend run dev:scheduler

dev-worker:
	pnpm --filter meeatwork-backend run dev:worker

build: build-backend build-frontend

build-backend:
	pnpm --filter meeatwork-backend run build

build-frontend:
	pnpm --filter meeatwork-frontend run build

typecheck: typecheck-backend typecheck-frontend

typecheck-backend:
	pnpm --filter meeatwork-backend run typecheck

typecheck-frontend:
	pnpm --filter meeatwork-frontend exec tsc -b --noEmit

test: test-backend test-frontend

test-backend:
	pnpm --filter meeatwork-backend run test

test-frontend:
	pnpm --filter meeatwork-frontend run test

lint: lint-backend lint-frontend

lint-backend:
	pnpm --filter meeatwork-backend run lint

lint-frontend:
	pnpm --filter meeatwork-frontend run lint

lint-fix:
	pnpm --filter meeatwork-backend run lint:fix
	pnpm --filter meeatwork-frontend run lint:fix

format:
	pnpm --filter meeatwork-backend run format
	pnpm --filter meeatwork-frontend run format

format-check:
	pnpm --filter meeatwork-backend run format:check
	pnpm --filter meeatwork-frontend run format:check

check: typecheck lint format-check

install:
	pnpm install

db-migrate:
	pnpm --filter meeatwork-backend run db:migrate

db-seed:
	pnpm --filter meeatwork-backend run db:seed

db-seed-mock:
	pnpm --filter meeatwork-backend run db:seed:mock

db-reset:
	pnpm --filter meeatwork-backend run db:reset

s3-up:
	@docker network inspect meebackup-network >/dev/null 2>&1 || docker network create meebackup-network
	docker compose -f compose.local.yaml up -d

s3-down:
	docker compose -f compose.local.yaml down
