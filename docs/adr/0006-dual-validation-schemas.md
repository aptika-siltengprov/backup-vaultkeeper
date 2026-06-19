# Keep dual validation schemas for Storage Targets

The backend Zod schema (`storage-targets-schemas.ts`, snake_case) and the
frontend Zod schema (`storage-target-form-schema.ts`, camelCase) were
candidates for unification into a single canonical schema. After review,
the divergence is **justified** — the two schemas serve legitimately
different purposes and cannot be collapsed without degrading one of them.

The backend schema is an **HTTP security boundary**: it validates every
incoming request independently of the frontend. The frontend schema is a
**UX form validator**: it knows about form modes (create vs. edit),
coerces string inputs from HTML fields, and produces user-friendly error
messages. Unifying them forces one schema to serve both masters.

## Considered Options

- **Single canonical camelCase schema, snake-case at the seam** — rejected.
  The backend cannot trust a frontend-owned schema for HTTP validation.
  A shared package adds monorepo tooling complexity for a ~20-line gain.
  Error messages diverge (developer-facing snake_case vs. user-friendly
  labels). Mode-dependent validation (secrets optional on edit) only
  applies to the frontend. Port coercion from string inputs only applies
  to the frontend. `STORAGE_TARGET_KEY_MAP` is still needed to
  reverse-map backend error responses back to form field names — the
  request-direction payload adapter (Candidate 3) does not cover this.

- **Backend schema only, frontend skips Zod** — rejected. The frontend
  needs instant, field-level validation for form UX without a server
  round-trip.

- **Keep both schemas, extract shared format-validation helpers** — accepted.
  The actual duplicated logic is ~20 lines: URL protocol check for S3
  endpoints and absolute-path check for local paths. Extract these into
  pure helpers (e.g. `isValidS3Endpoint(url)`, `isValidAbsolutePath(path)`)
  that both schemas call. The structural and semantic differences stay
  separate where they belong.

## Consequences

- Backend schema (`storage-targets-schemas.ts`) stays as-is — it is the
  authoritative HTTP validation and must not be weakened
- Frontend schema (`storage-target-form-schema.ts`) stays as-is — it owns
  form-specific concerns (mode, coercion, UX messages)
- `STORAGE_TARGET_KEY_MAP` stays — it serves the response direction
  (backend errors → frontend form fields), not just request payload
  translation
- Candidate 3 (`storage-target-payload.ts`) already absorbed the
  request-direction duplication
- Optional follow-up: extract ~20 lines of format checks into shared
  helpers — a small refactor, not an architecture change
