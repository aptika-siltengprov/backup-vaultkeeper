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
- **Styling**: Tailwind utility classes. Theme colors and radius tokens are defined as CSS variables in `src/index.css` under `:root`, `.dark`, and `@theme inline`. Dark mode toggled via `.dark` class on `<html>`.
- **shadcn/ui (`src/components/ui/`)**: Read-only primitives. Never edit files in `src/components/ui/` for theme or feature adjustments, and never run `pnpm dlx shadcn@latest add --overwrite`. Put customizations, variants, and spacing defaults in fork components under `src/components/shared/` or `src/features/<domain>/components/`. Enforced by `.husky/pre-commit` (staged diffs under `ui/` require `ALLOW_UI_EDIT=1`).
- **React 19 components**: Plain function components only. Do not use `forwardRef`; React 19 passes `ref` as a normal prop.
- **Feedback**: Display toasts via Sonner.
- **Page header & main action**: Every page puts its heading (title + one-line description) and its main action (e.g. `New project`) in the topbar/navbar via `usePageHeader` (`@/hooks/use-page-header`) — never render an in-page `<h1>`/title row or a primary action button inside page content.
- **Table search & filters**: Every table/list page uses `SearchFilterPill` (`@/components/shared/search-filter-pill`) for search and `FilterPill` (`@/components/shared/filter-pill`) for filters and sorting. Do not use a raw `<Input>` search box or `<Select>` filter dropdowns for these.

## UI & Styling Rules (Nova Medium Theme)

Flow: **Tokens (`src/index.css`) → Primitives (`src/components/ui/`, read-only) → Forks (`src/components/shared/`, `src/features/<domain>/components/`) → Routes (`src/routes/`)**.

- **Preset & theme**: `radix-nova` (`mauve` base, `yellow` accent, `figtree` font-sans).
- **Radius**: Derived from `--radius: 0.625rem` (10px base) in `src/index.css` via multiplicative scaling (`rounded-sm: 6px`, `rounded-md: 8px`, `rounded-lg: 10px`, `rounded-xl: 14px`, `rounded-4xl: 26px`, `rounded-full: 9999px`). Never hardcode arbitrary radii (e.g. `rounded-[14px]`). Table cells and rows stay square.
- **Spacing & padding**: Use only Tailwind's 4px scale steps (`1`, `2`, `3`, `4`, `5`, `6`, `8`, `10`); no arbitrary spacing values (e.g. `p-[18px]`). Stock Nova Cards and Dialogs default to `p-4` (`16px >= 14px`). Maintain **space inside a group < space between groups**.
- **Spacing Rules**: Four levels, from smallest to largest. Never skip to a bigger level inside a smaller one.
  - **Micro** (`gap-1`..`gap-3`): inside a single component (icon + label, label + input, toolbar controls).
  - **Group** (`gap-4` / `space-y-4`): between related blocks (form fields, card contents, stat items).
  - **Container** (`p-5`): padding of cards and panels.
  - **Section** (`gap-6` / `space-y-6`): between page sections and between cards in a grid.
  - Page content padding: `p-6` (or `p-5` in layout canvas).
  - No arbitrary values (`p-[18px]`) and no steps outside this scale.
- **Colors**: Use semantic tokens only (`bg-card`, `text-muted-foreground`, `bg-destructive/10`, `text-success`, `bg-warning/15`, etc.). Do not introduce raw Tailwind palette classes (`emerald-*`, `amber-*`, `red-*`, `blue-*`) in new or updated components.
- **`className` discipline**: Pass classes at call sites only for layout (`flex`, `grid`, `gap-*`, `space-y-*`) or an intentional one-off visual override. Never restate a primitive's default classes. If a non-trivial class string or variant pattern is repeated 3+ times, extract a fork in `src/components/shared/` (or `src/features/<domain>/components/` if domain-specific).
- **Shared forks**: Standardize pages around shared forks — `PageWrapper` (`@/components/shared/page-wrapper` for page root with `space-y-6` and no padding), `DataTable` (`@/components/shared/data-table` with `actionMode?: 'normal' | 'sticky'`), `TableActions` (`@/components/shared/table-actions`, driven by `TableActionModeContext` and `TableRow` `--row-bg`), `StatusBadge` (`@/components/shared/status-badge`), `FieldWrapper` (`@/components/shared/field-wrapper`), `ConfirmDialog` (`@/components/shared/confirm-dialog`), `SearchFilterPill` (`@/components/shared/search-filter-pill`), `FilterPill` (`@/components/shared/filter-pill`), and `usePageHeader` (`@/hooks/use-page-header`).

## Testing

- **Setup & polyfills**: Global browser polyfills (`PointerEvent`, `scrollIntoView`, `matchMedia`, `scrollTo`) are in `src/test/setup.ts` — do not repeat them in individual test files.
- **Environment**: Testing Library + jsdom.
- **Mocks**: `restoreMocks: true` is enabled in `vitest.config.ts`. Mock modules using `vi.mock(...)` + `await import(...)`.
- **Single test run**: `pnpm --filter meeatwork-frontend exec vitest run <path>`.
