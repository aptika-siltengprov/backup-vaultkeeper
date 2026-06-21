# Two-step credential flow over inline credentials in trigger payload

When the monitoring system triggers a backup on an App, the App needs
Storage Target credentials to upload data. Rather than sending the full
credentials in the trigger webhook payload, the trigger carries only a
job ID and callback URL. The App then makes a separate authenticated
request back to the monitoring system to fetch the credentials via a
dedicated endpoint.

**Considered Options**: Full credentials in the trigger payload;
pre-configured credentials on the App side; two-step fetch via
App Key-authenticated API endpoint.

Full credentials in the trigger payload was rejected because it sends
unmasked secrets (S3 secret keys, SFTP passwords, private keys) through
the push channel — the outbound HTTP request from the monitoring system
to the App. Even with Trigger Token authentication, this means secrets
travel in a request that could be logged by intermediate proxies, stored
in the App's request logs, or captured by the App's error handling. It
also couples the trigger command (a lightweight "do this" signal) with
credential delivery (a high-sensitivity operation), making the trigger
endpoint responsible for two very different concerns.

Pre-configured credentials on the App side was rejected because it
duplicates Storage Target configuration. Every App would need its own
copy of target credentials, updated whenever the operator changes them
in the monitoring system. This violates the monitoring system's role as
the single source of truth for Storage Target config and creates a
maintenance burden that grows linearly with the number of Apps.

The two-step flow was chosen because it keeps secrets out of the push
channel entirely. The trigger webhook is intentionally minimal — just
a job ID and callback URL. Credentials are fetched through the existing
App Key authentication mechanism (ADR-0004), which the App already has
and uses for other API calls. The credential fetch is a separate,
auditable API call that can be logged independently. If the trigger
token is compromised, the attacker can command the App to start a
backup but cannot obtain Storage Target credentials without also
compromising an App Key. The trade-off is one additional round trip
and the App needing two secrets (Trigger Token + App Key) instead of
one — but the dual-secret requirement is acceptable given the security
separation it provides.
