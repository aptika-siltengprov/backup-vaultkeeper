# 03: Reusable Git Credentials with encryption and Secret Masking

**What to build:** Allow operators to store reusable HTTPS Personal Access Tokens as named Git Credentials once and reuse or rotate them across private Git repositories, with AES-256-GCM encryption at rest, Secret Masking on API responses, and a dedicated management UI accessible from Dependencies.

**Blocked by:** 01: Local Node Dependency Target, manual scan, and Project Dependencies tab

**Status:** ready-for-agent

- [ ] Operators can create, list, update (label, optional username, and token rotation), and delete reusable Git Credentials via authenticated API endpoints.
- [ ] Git Credential labels are unique, tokens are encrypted at rest using the application's encryption utility, and API responses apply Secret Masking so plaintext tokens are never returned after submission.
- [ ] All Git Credential endpoints require authentication (`401` when unauthenticated) and use dual backend/frontend Zod validation.
- [ ] Operators can open a Git Credentials management dialog from the Dependencies UI to add, rotate, and delete credentials with clear feedback and confirmation on deletion.
- [ ] Backend HTTP/SQLite tests (verifying auth, encryption at rest, Secret Masking, rotation, and uniqueness validation) and frontend UI tests pass.
