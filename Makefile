.PHONY: dev dev-backend dev-frontend dev-scheduler build build-backend build-frontend
.PHONY: typecheck typecheck-backend typecheck-frontend
.PHONY: test test-backend lint lint-backend lint-frontend lint-fix
.PHONY: format format-check install
.PHONY: db-migrate db-seed db-reset

dev:
	@(trap 'kill 0' SIGINT; make dev-backend & make dev-frontend & make dev-scheduler & wait)

dev-backend:
	pnpm --filter grill-backend run dev

dev-frontend:
	pnpm --filter grill-frontend run dev

dev-scheduler:
	pnpm --filter grill-backend run dev:scheduler

build: build-backend build-frontend

build-backend:
	pnpm --filter grill-backend run build

build-frontend:
	pnpm --filter grill-frontend run build

typecheck: typecheck-backend typecheck-frontend

typecheck-backend:
	pnpm --filter grill-backend run typecheck

typecheck-frontend:
	pnpm --filter grill-frontend exec tsc -b --noEmit

test: test-backend test-frontend

test-backend:
	pnpm --filter grill-backend run test

test-frontend:
	pnpm --filter grill-frontend run test

lint: lint-backend lint-frontend

lint-backend:
	pnpm --filter grill-backend run lint

lint-frontend:
	pnpm --filter grill-frontend run lint

lint-fix:
	pnpm --filter grill-backend run lint:fix
	pnpm --filter grill-frontend run lint:fix

format:
	pnpm --filter grill-backend run format
	pnpm --filter grill-frontend run format

format-check:
	pnpm --filter grill-backend run format:check
	pnpm --filter grill-frontend run format:check

install:
	pnpm install

db-migrate:
	pnpm --filter grill-backend run db:migrate

db-seed:
	pnpm --filter grill-backend run db:seed

db-reset:
	pnpm --filter grill-backend run db:reset
