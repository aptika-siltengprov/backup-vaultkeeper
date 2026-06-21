# Trigger Token encrypted at rest over hash-only, OIDC, or HMAC

The monitoring system must authenticate outbound trigger requests to
monitored Apps. Each App has a single Trigger Token that the monitoring
system sends in the `Authorization` header. Unlike App Keys (which are
stored as SHA-256 hashes because the App sends them inbound), the
monitoring system must **read** the plain Trigger Token to include it
in outbound requests — so hash-only storage is impossible. The plain
token is encrypted at rest using AES-256-GCM with a key derived from
`BETTER_AUTH_SECRET`.

**Considered Options**: Hash-only storage (same pattern as App Keys);
OpenID Connect (monitoring system as IdP, Apps as relying parties);
HMAC signature on the webhook payload; plain token encrypted at rest.

Hash-only was rejected because the monitoring system cannot send a hash
— the App needs the plain token to verify it. Without the plain value,
the trigger webhook cannot be authenticated.

OIDC was rejected because it solves a trust-at-scale problem (thousands
of third-party apps across domains) that this system does not have.
The operator controls a handful of self-hosted Apps, all modifiable.
Implementing JWKS endpoints, key rotation, token issuance, and
`.well-known/openid-configuration` on the monitoring system — plus
OIDC-aware JWT verification on every App — is weeks of work for
security properties that a shared secret already provides.

HMAC was rejected because it adds complexity on both sides (signing
the payload, verifying the signature) without meaningful security
improvement over a bearer token for server-to-server commands on
private networks. The operator's Apps are self-hosted, not exposed
to the public internet.

Encrypted-at-rest was chosen because it preserves the "show once"
operator experience (matching the App Key pattern) while allowing
the system to decrypt and send the token when needed. AES-256-GCM
provides authenticated encryption (confidentiality + integrity). The
encryption key is derived from `BETTER_AUTH_SECRET`, which is already
required and available in every deployment. The security trade-off is
that the encryption key lives in the server's environment — but this
is the same trust boundary as the database file itself. If an attacker
has server access, they have the database regardless.
