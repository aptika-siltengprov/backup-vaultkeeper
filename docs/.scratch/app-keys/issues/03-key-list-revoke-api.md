Status: ready-for-agent

## What to build

Build the backend API endpoints for listing and revoking App Keys, plus the global keys listing endpoint.

**Service functions (add to `app-keys-service.ts`):**

`listKeysByApp(appId)`: Returns all keys for a given App (both active and revoked), ordered by creation date descending. Returns metadata only — no raw key values. Each row includes: id, label, key_prefix, last_used_at, revoked_at, created_at.

`listAllKeys()`: Returns all keys across all Apps, joined with the App name and App id. Used by the global App Keys page. Same metadata-only constraint.

`revokeKey(keyId)`: Sets `revoked_at` to the current ISO timestamp on the specified key row. Throws 404 if key doesn't exist. Already-revoked keys can be re-revoked (idempotent — just updates the timestamp).

**Routes (add to `app-keys-routes.ts`):**

- `GET /api/apps/:appId/keys` — List keys for an App. Validates App exists (404 otherwise). Behind `requireAuth`.
- `DELETE /api/apps/:appId/keys/:keyId` — Revoke a key. Returns 204 on success. Behind `requireAuth`.
- `GET /api/app-keys` — Global list of all keys across all Apps. Each row includes the App name. This is a separate top-level route registered in the routes index. Behind `requireAuth`.

**Tests:**

- GET list for App returns metadata only (no raw key values, no key_hash)
- GET list includes both active and revoked keys
- GET list for non-existent App returns 404
- GET list without auth returns 401
- DELETE revokes the key (sets `revoked_at`)
- DELETE for non-existent key returns 404
- DELETE without auth returns 401
- GET global list returns keys joined with App names
- GET global list without auth returns 401

## Acceptance criteria

- [ ] `listKeysByApp` returns all keys for an App (metadata only, no raw values)
- [ ] `listAllKeys` returns all keys across all Apps joined with App name
- [ ] `revokeKey` sets `revoked_at` timestamp on the key
- [ ] `GET /api/apps/:appId/keys` endpoint works behind `requireAuth`
- [ ] `DELETE /api/apps/:appId/keys/:keyId` endpoint works behind `requireAuth`
- [ ] `GET /api/app-keys` global endpoint works behind `requireAuth`
- [ ] All specified tests pass

## Blocked by

- [02-key-creation-api](./02-key-creation-api.md)
