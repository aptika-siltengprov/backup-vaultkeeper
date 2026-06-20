# Docker Compose infrastructure

Status: ready-for-agent

## Parent

[PRD](../prd.md)

## What to build

A `docker-compose.yml` at the project root providing local dev services for testing Storage Target connectivity. No application code changes.

After this slice, `docker compose up -d` starts:

- **RustFS** (`rustfs/rustfs:latest`) on ports 9000 (S3 API) and 9001 (web console), credentials `rustfsadmin`/`rustfsadmin`, data persisted via a named Docker volume, with a health check against the live endpoint.
- **Bucket init** (`amazon/aws-cli:latest`) — a one-shot container that waits for RustFS to be healthy, then runs `aws s3 mb s3://backups` against the RustFS endpoint. Uses `|| true` so restarts don't fail when the bucket already exists.
- **SFTP** (`atmoz/sftp:latest`) on port 2222 (mapped from container port 22), started with command `backupuser:backuppass:1001:100:backups`. This auto-creates user `backupuser` with password `backuppass` and a writable `backups/` directory under the chroot home.

## Acceptance criteria

- [ ] `docker-compose.yml` exists at project root with all three services
- [ ] `docker compose up -d` brings up RustFS, bucket init completes, SFTP starts
- [ ] RustFS S3 API reachable at `http://localhost:9000` with `rustfsadmin`/`rustfsadmin`
- [ ] Bucket `backups` exists in RustFS after init container runs
- [ ] SFTP reachable at `localhost:2222` with `backupuser`/`backuppass`
- [ ] Restarting the stack does not fail (init container handles existing bucket gracefully)
- [ ] RustFS data persists across container restarts via named volume

## Blocked by

None - can start immediately
