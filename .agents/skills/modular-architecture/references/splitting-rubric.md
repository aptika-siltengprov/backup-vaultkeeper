# Splitting Rubric & File-Size Ceilings

Keep code per file low by splitting along **genuine responsibility seams**, never by slicing a cohesive module arbitrarily at a line number.

## Soft LOC Ceilings

These are **review and split triggers**, not hard compiler errors:

| File Category | Target LOC | Review / Split Trigger | Notes |
| --- | --- | --- | --- |
| React UI components & custom hooks | <= 150 | > 200 | Extract form schemas/adapters, variant sub-forms, or orchestration hooks |
| TanStack Router route files (`src/routes/**`) | <= 80–120 | > 150 | Routes hold loader/search/wiring only; page UI lives in `features/<domain>/components/` |
| Backend domain / store / adapter / API client modules | <= 200–250 | > 250–300 | Separate pure domain logic (`*.domain.ts`) from SQLite I/O (`*.store.ts`), or split by resource |
| Zod schemas & domain type modules | <= 200–250 | > 300 | Group by domain/resource; keep API→UI mappers colocated with domain types |
| Test suites (`*.test.ts(x)`) | <= 350 | > 400 | Split by user capability or scenario (e.g. `*-crud.test.ts`, `*-secrets.test.ts`) |
| Exemptions | — | — | Append-only SQL migrations (`db-init-service.ts`), generated `routeTree.gen.ts`. Split `prod-seed` data per domain (`seed/<domain>-seed.ts`). |

## When to Split (Genuine Seams)

Split a file when it crosses a target ceiling **and** exhibits at least one of these SOLID/cohesion seams:

1. **Pure logic vs. I/O (Dependency Inversion & Testability)**
   - Symptom: Business rules, state transitions, validation invariants, secret masking, or calculations sit inline alongside `db.prepare()`, `fetch()`, filesystem, or network calls.
   - Split: Move pure logic into `*.domain.ts` (or `*-form-adapter.ts` on frontend); leave SQL/HTTP orchestration in `*.store.ts` or `*-api.ts`.
2. **Variant Proliferation (Open/Closed Principle)**
   - Symptom: Multi-branch `if/switch` blocks over a discriminator (`s3` / `sftp` / `local`, `http` / `tcp` / `dns` / `ssl`) inside one service or modal.
   - Split: Extract one file per variant implementing a shared union/port (e.g., `storage-drivers/`, `uptime-probes/`, or `s3-fields.tsx` / `sftp-fields.tsx` / `local-fields.tsx`).
3. **Multiple Reasons to Change (Single Responsibility)**
   - Symptom: One file changes for unrelated reasons (e.g., dialog chrome + Zod validation + payload mapping + API calls + multi-section state).
   - Split: Separate shell component, form schema/adapter, sub-section components, and custom hook.
4. **Wide Interface / Flag Proliferation (Interface Segregation)**
   - Symptom: A function or component takes > 5–6 unrelated parameters/props or boolean mode flags that select divergent behaviors.
   - Split: Divide into distinct components/functions with narrow parameter objects or slot/children composition.
5. **Large Integration Test Files (> 400 LOC)**
   - Symptom: A single test file covers CRUD, auth/secrets, edge cases, and concurrency/scheduling together.
   - Split: Split by capability/scenario while continuing to test **through the module's public interface** (`index.ts` or HTTP/route boundary).

## Deep-Module Guardrails (When NOT to Split)

Low LOC per file must **never** collapse into fragmented shallow modules (`codebase-design`):

- **Pass the deletion test**: Never extract a single-caller wrapper or pass-through layer (`ADR-0003`). If inlining the helper would not duplicate complexity or mix I/O with pure rules, keep it together.
- **No hypothetical ports**: Never create `IXxxRepository` interfaces for a single SQLite store. Two real adapters justify a seam; one adapter is indirection.
- **Avoid micro-file explosion**: Never split CRUD operations into 15-line single-function files (`create-x.ts`, `update-x.ts`, `delete-x.ts`). Group cohesive operations for one resource in `<resource>-api.ts` or `<resource>.store.ts` (<= 250 LOC).
- **Split internally behind one facade**: When a deep module's implementation grows past ~250 LOC, split *internal* collaborators (`*.domain.ts`, `*.store.ts`, adapters) behind a single narrow `index.ts` interface so callers only learn one surface.

## When Exceeding Soft LOC Is Better (Exception Criteria)

Cohesion and locality beat arbitrary line counts. A file **should stay together** past its soft ceiling when **all** five split triggers above are false and at least one of these holds:

- **Single cohesive responsibility**: Only one actor / reason to change exists, and splitting would produce horizontal slices (`*-helpers.ts`, `*-part2.ts`, single-caller `use-*.ts`) that force file hopping without creating an independent seam.
- **Splitting increases coupling**: Moving part of the file out would force prop drilling (e.g. threading 8+ props/setters to a one-off child component) or leak private types (`*Row` records, partial transaction helpers) across module files.
- **Flat, low-complexity declarative code**: Length comes from declarative definitions with shallow control flow — e.g. TanStack Table `ColumnDef<T>[]` lists, single-entity Zod schemas/unions, static lookup maps, or state-transition tables.
- **Deep module with defensive edge cases**: A single narrow interface (`<= 3–5` exports) hides rich internal validation or edge-case guards where keeping helpers local makes fixes safer and faster.

### Exception Protocol

When keeping a file above its review trigger (`> 200` UI or `> 250–300` backend/API):

1. **Confirm no real seam applies** — verify pure logic vs. I/O, variant proliferation, and unrelated actors are not mixed.
2. **Enforce internal shape instead of file lines** — keep nesting shallow (`<= 2–3` levels via early returns), keep individual functions/hooks concise (`<= 40–50` LOC), and keep the exported surface narrow.
3. **Record the intent** — add a brief one-line comment at the top of the file (or note in the commit/review) explaining *why* staying together preserves cohesion so later edits do not force an artificial split.
