# 05: Scheduled Dependency Scans in the scheduler process

**What to build:** Automate periodic Dependency Scans inside the existing `scheduler` process according to each Dependency Target's schedule preset (`daily`, `weekly`, or `manual`, defaulting to `daily`), while pausing scans for archived Projects, preventing overlapping runs, and keeping scan history bounded.

**Blocked by:** 01: Local Node Dependency Target, manual scan, and Project Dependencies tab

**Status:** ready-for-agent

- [ ] Each Dependency Target has a configurable schedule preset (`daily`, `weekly`, or `manual`, defaulting to `daily`) editable from the Project Dependencies tab.
- [ ] The existing `scheduler` process invokes the Dependency Tracking scheduler tick to run scans for due targets (`>= 24h` since last scan or never scanned for `daily`; `>= 7d` or never scanned for `weekly`) without introducing a new Compose service.
- [ ] Scheduled ticks skip `manual` targets and all targets belonging to archived Projects; restoring an archived Project resumes its scheduled scans automatically.
- [ ] Overlapping scheduler ticks are skipped safely, and concurrent scans on the same Dependency Target (e.g., manual trigger overlapping a scheduled run) are prevented.
- [ ] Scan history for each Dependency Target is automatically pruned to retain the most recent 30 Dependency Scans on scan completion.
- [ ] The UI clearly displays each target's schedule preset, last scan timestamp, and scan trigger type (`scheduled` vs. `manual`) in scan history.
- [ ] Scheduler tick tests against real SQLite (covering due-target selection, archived Project exclusion, overlap guard, and 30-run history pruning) and UI tests pass.
