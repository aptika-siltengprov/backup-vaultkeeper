# Frontend Agent Guidelines (meeatwork-frontend)

Conventions and rules for `apps/frontend` (React 19 SPA with TanStack Router).

## Architecture

- **Root & mounting**: `src/main.tsx` root mount, `src/index.css` Tailwind v4 theme variables.
- **Vertical domain features (`src/features/<domain>/`)**: Build new domain work (`backup`, `tasks`, `uptime`) in `src/features/<domain>/` with `api/` (resource-grouped `<resource>-api.ts`), `components/`, `hooks/`, `schemas/`, `types/` (domain models + `snake_case` → `camelCase` mappers), and a public `index.ts` barrel. Cross-feature imports go only through `@/features/<domain>`. See the `modular-architecture` skill for splitting recipes and file-size guidelines.
- **Thin route adapters (`src/routes/`)**: TanStack Router file-based routes own only route config (`staticData`, `validateSearch`, `loader`), `<Await>`/loading/error boundaries, and route-level tests (`-index.test.tsx`, `-$id.test.tsx`). Files/folders prefixed with `-` are ignored by TanStack Router; `routeTree.gen.ts` is GENERATED — never edit by hand.
- **Legacy coexistence**: Existing flat `src/services/`, monolithic `src/types/`, and route-local `-components/` coexist until migrated via the scoped boy-scout rule (keep bugfixes surgical; extract new/changed slices during feature work or a dedicated `refactor` commit).
- **Shared primitives**: `src/components/ui/` for shadcn/ui primitives, `src/components/shared/` for domain-agnostic cross-page components, `src/lib/` and `src/hooks/` for domain-agnostic utilities/hooks.

## Tech Stack

| Component           | Library / Tool                                                      |
| ------------------- | ------------------------------------------------------------------- |
| Framework & Bundler | React 19, Vite 8                                                    |
| Routing             | TanStack Router (file-based)                                        |
| Forms & Tables      | TanStack Form, TanStack Table                                       |
| Styling             | TailwindCSS v4, shadcn/ui (Radix), class-variance-authority (`cva`) |
| Icons               | `@remixicon/react` (exclusive icon set)                             |
| Feedback            | Sonner (toasts)                                                     |
| Validation          | Zod 4                                                               |
| Testing             | Vitest 4, Testing Library, jsdom                                    |

## Commands

Run from repo root or package directory (`apps/frontend`):

```bash
# From workspace root:
pnpm --filter meeatwork-frontend run dev
pnpm --filter meeatwork-frontend run build
pnpm --filter meeatwork-frontend run preview
pnpm --filter meeatwork-frontend run typecheck # tsc -b
pnpm --filter meeatwork-frontend run lint
pnpm --filter meeatwork-frontend run test
pnpm --filter meeatwork-frontend exec vitest run <path> # single test
```

## Conventions

- **Path alias**: `@/` maps to `apps/frontend/src/` (`import { Button } from '@/components/ui/button'`).
- **Navigation**: Use `<Link>` and `useNavigate` from `@tanstack/react-router`.
- **Deferred data loading**: Route `loader`s return promises (e.g. `{ appsPromise: fetchApps() }`) unwrapped in page components with `<Await promise={...} fallback={<TableSkeleton />}>`.
- **Cache invalidation**: After modal actions or mutations (create/update/delete), trigger cache re-fetch using `const router = useRouter(); router.invalidate()`.
- **Breadcrumbs**: Set `staticData: { breadcrumb: 'Title' }` on route configurations for `use-breadcrumbs.ts`.
- **API clients & types**: Place new resource clients in `src/features/<domain>/api/<resource>-api.ts` (resource-grouped, `<= 250` LOC — replaces the legacy one-function-per-file convention in `src/services/`). Colocate `*.test.ts` and domain types + `snake_case` → `camelCase` mappers in `src/features/<domain>/types/`. Keep the intent split:
  - **Queries (GET)**: Return `Promise<T>` and throw `Error` on `!res.ok` (so Router `<Await>` and `errorComponent` catch loading and error states). Accept optional `signal?: AbortSignal`.
  - **Mutations (POST/PUT/DELETE)**: Return discriminated union `{ success: true, data } | { success: false, error, fieldErrors? }` so modals and forms handle field errors and toasts without try/catch blocks.
- **Component & route sizing**: Keep `src/routes/` files thin (`<= 80–120` LOC) as pure router adapters. Target `<= 150` LOC for React components and custom hooks; above ~200 LOC, extract form schemas/payload adapters, variant field sections, column defs, or orchestration hooks (see `modular-architecture` skill).
- **Forms & error binding**: TanStack Form (`useForm`) with Zod schemas. Inputs wrapped in `FieldWrapper` (`@/components/shared/field-wrapper`). Bind server field errors into field displays using `mergeErrors(field.state.meta.errors, serverFieldErrors?.[field.name])` from `@/components/shared/field-errors`.
- **UI primitives & icons**:
  - **Icons**: Exclusively `@remixicon/react` (`RiAddLine`, `RiDeleteBinLine`, etc.). NEVER import `lucide-react` or write inline SVGs.
  - **Placeholders**: Use `@/components/shared/placeholder-states` (`TableSkeleton`, `EmptyState`, `ErrorState`).
  - **Dialogs**: Use `ConfirmDialog` (`@/components/shared/confirm-dialog`) for destructive confirmations.
- **Styling**: Tailwind utility classes. Theme colors defined as CSS variables in `src/index.css` under `@theme`. Dark mode toggled via `.dark` class on `<html>`.
- **shadcn/ui**: Located in `src/components/ui/`. Add via `pnpm dlx shadcn@latest add <component>` (run inside `apps/frontend`) or implement manually with `cva` + `cn()`.
- **React 19 components**: Plain function components only. Do not use `forwardRef`; React 19 passes `ref` as a normal prop.
- **Feedback**: Display toasts via Sonner.

## Testing

- **Setup & polyfills**: Global browser polyfills (`PointerEvent`, `scrollIntoView`, `matchMedia`, `scrollTo`) are in `src/test/setup.ts` — do not repeat them in individual test files.
- **Environment**: Testing Library + jsdom.
- **Mocks**: `restoreMocks: true` is enabled in `vitest.config.ts`. Mock modules using `vi.mock(...)` + `await import(...)`.
- **Single test run**: `pnpm --filter meeatwork-frontend exec vitest run <path>`.
