# 02: Standardize Backup Schedule and Verification Schedule evaluation on UTC

**What to build:** **Backup Schedule** and **Verification Schedule** cron expressions execute on the exact same UTC minute boundaries shown in summary next-run previews, and operators see `(UTC)` clearly labeled on schedule inputs in the UI.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] All scheduler cron expression matching uses UTC date/time accessors so execution aligns with UTC next-run summary calculations regardless of host timezone.
- [ ] Backup configuration dialogs label **Backup Schedule** and **Verification Schedule** fields with `(UTC)` so operator expectations match execution.
- [ ] Scheduler cron tests executed under a non-UTC process timezone prove scheduler tick matching and next-run calculation agree; frontend tests verify the `(UTC)` schedule labels.
