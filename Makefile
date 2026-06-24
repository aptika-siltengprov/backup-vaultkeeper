.PHONY: dev dev-backend dev-frontend dev-scheduler build build-backend build-frontend
.PHONY: typecheck typecheck-backend typecheck-frontend
.PHONY: test test-backend lint lint-backend lint-frontend lint-fix
.PHONY: format format-check install

dev:
	@(trap 'kill 0' SIGINT; make dev-backend & make dev-frontend & make dev-scheduler & wait)

dev-backend:
	cd backend && npm run dev

dev-frontend:
	cd frontend && npm run dev

dev-scheduler:
	cd backend && npm run dev:scheduler

build: build-backend build-frontend

build-backend:
	cd backend && npm run build

build-frontend:
	cd frontend && npm run build

typecheck: typecheck-backend typecheck-frontend

typecheck-backend:
	cd backend && npm run typecheck

typecheck-frontend:
	cd frontend && npx tsc -b --noEmit

test: test-backend test-frontend

test-backend:
	cd backend && npm run test

test-frontend:
	cd frontend && npm run test

lint: lint-backend lint-frontend

lint-backend:
	cd backend && npm run lint

lint-frontend:
	cd frontend && npm run lint

lint-fix:
	cd backend && npm run lint:fix
	cd frontend && npm run lint:fix

format:
	cd backend && npm run format
	cd frontend && npm run format

format-check:
	cd backend && npm run format:check
	cd frontend && npm run format:check

install:
	cd backend && npm install
	cd frontend && npm install
