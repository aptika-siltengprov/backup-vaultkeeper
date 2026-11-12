.PHONY: dev dev-backend dev-frontend dev-scheduler dev-worker build build-backend build-frontend
.PHONY: typecheck typecheck-backend typecheck-frontend
.PHONY: test test-backend test-frontend lint lint-backend lint-frontend lint-fix
.PHONY: format format-check install
.PHONY: db-migrate db-seed db-reset

dev:
	@(trap 'kill 0' SIGINT; make dev-backend & make dev-frontend & make dev-scheduler & make dev-worker & wait)

dev-backend:
	pnpm --filter vaultkeeper-backend run dev

dev-frontend:
	pnpm --filter vaultkeeper-frontend run dev

dev-scheduler:
	pnpm --filter vaultkeeper-backend run dev:scheduler

dev-worker:
	pnpm --filter vaultkeeper-backend run dev:worker

build: build-backend build-frontend

build-backend:
	pnpm --filter vaultkeeper-backend run build

build-frontend:
	pnpm --filter vaultkeeper-frontend run build

typecheck: typecheck-backend typecheck-frontend

typecheck-backend:
	pnpm --filter vaultkeeper-backend run typecheck

typecheck-frontend:
	pnpm --filter vaultkeeper-frontend exec tsc -b --noEmit

test: test-backend test-frontend

test-backend:
	pnpm --filter vaultkeeper-backend run test

test-frontend:
	pnpm --filter vaultkeeper-frontend run test

lint: lint-backend lint-frontend

lint-backend:
	pnpm --filter vaultkeeper-backend run lint

lint-frontend:
	pnpm --filter vaultkeeper-frontend run lint

lint-fix:
	pnpm --filter vaultkeeper-backend run lint:fix
	pnpm --filter vaultkeeper-frontend run lint:fix

format:
	pnpm --filter vaultkeeper-backend run format
	pnpm --filter vaultkeeper-frontend run format

format-check:
	pnpm --filter vaultkeeper-backend run format:check
	pnpm --filter vaultkeeper-frontend run format:check

install:
	pnpm install

db-migrate:
	pnpm --filter vaultkeeper-backend run db:migrate

db-seed:
	pnpm --filter vaultkeeper-backend run db:seed

db-reset:
	pnpm --filter vaultkeeper-backend run db:reset
