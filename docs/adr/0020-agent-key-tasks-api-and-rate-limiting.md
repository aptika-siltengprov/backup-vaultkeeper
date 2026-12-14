# Agent Key Authentication and Rate Limiting for Tasks API

AI agents and automated workflows need programmatic access to the Task & Project Management domain without using interactive Better Auth browser cookies or gaining access to Backup, Uptime, or User administration. They authenticate using **Agent Keys** — temporary, revocable, User-scoped bearer tokens (`Authorization: Bearer mw_ag_...`) validated via SHA-256 hash lookup in `agent_keys`.

**Considered Options**:
1. **Reusing Better Auth sessions or Backup Keys**: Better Auth is designed for interactive browser users, while Backup Keys are strictly single-Project-scoped for backup streaming. Extending Backup Keys to Tasks would conflate operational backup credentials with User-scoped task automation.
2. **Dedicated `/api/agent/*` endpoints vs dual-auth on existing Tasks routes**: Duplicating all Task, Subtask, Milestone, Task Label, My Focus, and Project-task endpoints under `/api/agent/*` would double the route and Zod schema surface. Instead, Tasks-domain routes use `requireTasksAuth` (accepting either a Better Auth session or an Agent Key) and enforce Agent Key scope/permission checks at the middleware and route boundaries.
3. **Global IP rate limiter vs two-layer per-Agent-Key rate limiter**: Agents burst more frequently than browser sessions and may share an egress IP. Like `backupClientAuth`, Agent Key requests skip the global IP limiter in `app.ts` and pass through a pre-auth IP limiter (counting only `401`/`403` responses) followed by a post-auth per-key bucket (`agent_key:<id>`) using a higher env-configured default or an optional per-key custom limit.

**Consequences**:
- **Security & Blast Radius**: Every Agent Key requires an explicit expiration (`expiresAt`, bounded by a configurable max TTL), can be revoked at any time, can optionally be restricted to a `projectIds` allowlist, never accesses archived Projects, and is blocked (`403`) from Project mutations, `Permanent Delete` of Tasks, and `DELETE` of Milestones or Task Labels.
- **Management Isolation**: `/api/agent-keys` requires a human Better Auth session (`requireAuth`); Agent Keys cannot mint, inspect, or revoke keys.
- **In-Memory Rate Limiting**: Per-key custom rate limits use an in-memory `express-rate-limit` store consistent with the single-process Express backend.
