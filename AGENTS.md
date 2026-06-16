# AGENTS.md

Project-wide conventions for AI coding agents.

## Architecture

```
.
├── backend/
│   ├── src/
│   │   ├── config/            # Typed env config (dotenv)
│   │   ├── controllers/       # Route handlers → delegate to services
│   │   ├── middlewares/       # Error, 404, request log
│   │   ├── routes/            # Express Router defs
│   │   ├── services/          # Biz logic (pure fns, no HTTP)
│   │   ├── types/             # Shared interfaces & types
│   │   ├── utils/             # Logger (Winston), AppError class
│   │   ├── app.ts             # Express app assembly (middleware chain)
│   │   └── server.ts          # Entry point + graceful shutdown
...
│   │   ├── components/ui/     # shadcn/ui primitives (Button, Card, etc.)
│   │   ├── layouts/           # Page shells w/ <Outlet />
│   │   ├── pages/             # Route-level pages
│   │   ├── lib/               # Utils (cn() helper)
│   │   ├── app.ts             # BrowserRouter + Routes
│   │   ├── main.tsx           # React root mount
│   │   └── index.css          # Tailwind v4 + CSS variable theme
...
└── AGENTS.md                  # This file
```

## Tech Stack

| Layer    | Tech                               |
| -------- | ---------------------------------- |
| Backend  | Express 5, Winston, Morgan, Helmet |
| Frontend | React 19, Vite 8, React Router 7   |
| Styling  | TailwindCSS v4, shadcn/ui, CVA     |
| Language | TypeScript (strict, both apps)     |
| Modules  | ESM (`"type": "module"`) both      |

## Conventions

### Backend

- **Layered**: Routes → Controllers → Services. Controllers handle HTTP (req/res). Services handle logic (pure, testable).
- **Error handling**: Throw `AppError` from `utils/app-error.ts`. Global handler catches unknown.
- **Logging**: Shared `logger` from `utils/logger.ts`. No `console.log`. Winston: colorized in dev, JSON in prod.
- **Env vars**: Read in `config/index.ts` via `getEnvVar()`. Add new vars there w/ default or required.
- **File extensions**: Use `.js` in import paths (e.g., `import { foo } from "./bar.js"`) — NodeNext req.
- **New routes**: Controller in `controllers/`, service in `services/`, register router in `routes/index.ts`.

### Frontend

- **Path alias**: `@/` for imports from `src/` (e.g., `import { Button } from "@/components/ui/button"`).
- **Styling**: Tailwind utilities. Theme colors = CSS vars in `index.css` under `@theme`. Dark mode via `.dark` class on `<html>`.
- **shadcn/ui**: In `components/ui/`. Add via `npx shadcn@latest add <component>` or write manually (CVA + cn pattern).
- **Pages**: One file per page in `pages/`. Wrap in layout w/ `<Outlet />` in `layouts/`.
- **Routing**: React Router v7 in `app.tsx`. Use `<Link>`, `useNavigate`.
- **No forwardRef**: React 19 passes `ref` as normal prop. Use plain fn components.

### General

- **TypeScript strict**: Both apps. No `any` unless justified.
- **No console.log** in backend — Winston. Frontend OK for debug.
- **Named exports** preferred. Default export only for `app.tsx`.
- **File naming**: kebab-case for source files (e.g., `health-controller.ts`). Config/metadata exempt (`.gitignore`, `package.json`, `AGENTS.md`).

## Make Commands

All common tasks are exposed via the root `Makefile`. Run from repo root.

| Command | Description |
|---|---|
| `make dev` | Run both backend and frontend dev servers in parallel |
| `make dev-backend` | Backend dev server only (nodemon + tsx) |
| `make dev-frontend` | Frontend dev server only (Vite) |
| `make build` | Build both backend and frontend |
| `make build-backend` | Compile backend TypeScript to `dist/` |
| `make build-frontend` | Typecheck + Vite production build |
| `make typecheck` | Typecheck both packages |
| `make typecheck-backend` | Backend `tsc --noEmit` |
| `make typecheck-frontend` | Frontend `tsc -b --noEmit` |
| `make lint` | Run ESLint on both packages |
| `make lint-backend` | Backend ESLint only |
| `make lint-frontend` | Frontend ESLint only |
| `make lint-fix` | ESLint auto-fix on both packages |
| `make format` | Run Prettier `--write` on both packages |
| `make format-check` | Prettier `--check` (CI-friendly, no mutations) |
| `make test` | Run backend Vitest tests |
| `make install` | `npm install` in both packages |

## Agent skills

### Issue tracker

Issues and PRDs live as markdown files under `docs/.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical triage roles mapped 1:1 to their label names (needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context — one `CONTEXT.md` at root plus `docs/adr/` for architectural decisions. See `docs/agents/domain.md`.
