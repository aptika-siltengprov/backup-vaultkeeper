# Frontend Features (Vertical Slices + Thin Routes)

Organize frontend domain code in `apps/frontend/src/features/<domain>/`, keep `src/routes/` strictly as thin TanStack Router adapters, and keep UI components small and composable.

## Target Directory Layout

```text
apps/frontend/src/
├── components/
│   ├── ui/                        # shadcn/ui primitives (Radix + cva + cn)
│   └── shared/                    # Domain-agnostic UI (DataTable, ConfirmDialog, FieldWrapper, EmptyState...)
├── lib/                           # Domain-agnostic helpers (cn, date, formatters, cron-validate)
├── hooks/                         # App-shell / domain-agnostic hooks (use-mobile, use-breadcrumbs, use-page-header)
├── features/
│   ├── backup/                    # Apps, App Keys, Storage Targets, Backup Jobs
│   ├── tasks/                     # Projects, Board, Table, Milestones, Task Detail, My Focus, Archived
│   └── uptime/                    # Uptime Overview, Projects, Services, Monitors, Incidents
│       ├── index.ts               # Public barrel for routes & cross-feature composition
│       ├── api/                   # Resource-grouped API modules (<resource>-api.ts, <=250 LOC)
│       ├── components/            # Domain components, modals, field sections, column defs
│       ├── hooks/                 # Domain hooks (use-*.ts, <=150 LOC)
│       ├── schemas/               # Zod schemas & form payload adapters
│       └── types/                 # Domain types + snake_case → camelCase API mappers
└── routes/                        # Thin TanStack Router file-based routes + colocated route tests (-*.test.tsx)
```

*(Existing flat `src/services/`, `src/types/`, and route-local `-components/` coexist during gradual boy-scout cleanup; place all new features in `src/features/<domain>/`.)*

## Layer Ownership

### 1. Routes (`src/routes/`) — Thin Router Adapters (<= 80–120 LOC)
- Own only TanStack Router configuration (`createFileRoute`, `staticData: { breadcrumb }`, `validateSearch`, `loader`), `<Await>` + `<TableSkeleton>` / `<ErrorState>` boundaries, and rendering a feature page component imported from `@/features/<domain>`.
- Keep route tests (`-index.test.tsx`, `-$id.test.tsx`) colocated with the `-` prefix so TanStack Router excludes them from route generation.

### 2. Resource-Grouped API Clients (`features/<domain>/api/<resource>-api.ts`)
- Group cohesive endpoints for one resource in `<resource>-api.ts` (target <= 200–250 LOC; colocate `<resource>-api.test.ts`). Do **not** create one-function-per-file micro-modules.
- If request/response payload transformation grows bulky, extract `<resource>-mapper.ts` or place mappers in `features/<domain>/types/`.
- Keep the existing intent contract:
  - **Queries (`GET`)**: Accept `signal?: AbortSignal`, return `Promise<T>`, and throw `Error` on `!res.ok` so `<Await>` and `errorComponent` handle loading/error states.
  - **Mutations (`POST` / `PUT` / `PATCH` / `DELETE`)**: Return `{ success: true, data } | { success: false, error, fieldErrors? }` so forms and modals avoid repetitive `try/catch` boilerplate.

### 3. Domain Types (`features/<domain>/types/`)
- Store domain models, API response DTOs, and `snake_case` → `camelCase` mappers alongside their owning feature instead of appending to monolithic root `types/*.ts` files.
- Import another feature's public types or components only through `@/features/<domain>` (`index.ts`).

## Splitting Large UI Components, Modals & Tables

When a component approaches ~150 LOC (review/split trigger > 200 LOC), split along natural React seams (matching the pattern established in `storage-targets/-components/`):

1. **Form Schema & Payload Adapter (`schemas/<entity>-form-schema.ts`)**: Isolate Zod schemas, initial form defaults, and `toPayload()` builders as pure TypeScript functions (easy to unit test without mounting DOM).
2. **Variant / Tab Field Sections (`components/<variant>-fields.tsx`)**: Extract type-specific or section-specific form blocks (e.g., `s3-fields.tsx`, `http-fields.tsx`, `dns-fields.tsx`, `assertions-section.tsx`) instead of stacking 500+ lines of conditional JSX inside one modal.
3. **Orchestration Hook (`hooks/use-<action>.ts`)**: Extract non-trivial form submission, router invalidation (`router.invalidate()`), toast feedback, and local async state when state logic crowds out rendering.
4. **DataTable Columns (`components/<resource>-columns.tsx`)**: Keep `ColumnDef<T>[]` separate from the page view and render via shared `<DataTable>` (see `datatable` skill for table patterns and `ActionMenu`).
5. **Presentational Shell (`components/<entity>-modal.tsx` / `<entity>-page.tsx`)**: Keep the root component focused on layout, composition, and props/slots (`<= 150 LOC`).

Apply `vercel-react-best-practices` alongside these splits (prefer derived values during render over sync `useEffect`s, keep React 19 components ref-prop native without `forwardRef`, use `@remixicon/react` exclusively).
