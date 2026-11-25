# 02: Verification health visibility across Backup Dashboard, Project Hub, and Project Backups tab

**What to build:** Derive each Project's verification health from the most recent Backup File Verification of its latest successful Backup Job—keeping Overdue Backup strictly about backup recency—and surface failed verifications prominently across the Backup Dashboard, Project Hub (Project Cards and All Projects Table), and Project Backups tab so operators immediately see when a Project's latest backup file is missing or corrupted on its Storage Target.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Each Project's derived verification health (`lastVerificationStatus: 'success' | 'failed' | null` and `lastVerifiedAt: string | null`) is computed strictly from the most recent Backup File Verification record of the Project's latest `success` Backup Job
- [ ] Overdue Backup calculation remains unchanged and strictly reflects backup recency
- [ ] A failed Backup File Verification on the latest `success` Backup Job marks the Project's verification health as `'failed'` even if an older fallback Backup Job passed verification
- [ ] A subsequent passing manual Backup File Verification on that Backup Job, or a new `success` Backup Job that passes completion verification, flips verification health back to `'success'`
- [ ] Projects with no `success` Backup Job, or whose latest `success` Backup Job has no verification records, report `null` (unverified) and are not flagged as failed
- [ ] Backup Dashboard API includes `verification_failed_projects` (active, non-archived Projects with `'failed'` verification health, including Project identity, Backup Job ID, verified timestamp, and error message)
- [ ] Project Hub summary API exposes `lastVerificationStatus` and `lastVerifiedAt` on each Project's backup summary
- [ ] Backup Dashboard displays a destructive verification-failed banner alongside the Overdue Backup banner when `verification_failed_projects` is non-empty
- [ ] Project Hub Project Card displays a destructive "Verification Failed" badge alongside any Overdue Backup badge, and the All Projects Table indicates verification failure in its Backup column
- [ ] Project Backups tab displays a warning banner when the Project's latest successful Backup Job failed verification
- [ ] Backend HTTP API tests and frontend view tests verify `success`, `failed`, and `null` states, fallback-job edge case, archived-Project exclusion, and independence from Overdue Backup
