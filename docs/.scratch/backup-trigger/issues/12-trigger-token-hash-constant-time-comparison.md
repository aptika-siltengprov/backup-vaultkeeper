Status: implemented

## What to build

The `validateTriggerToken` function in `apps-service.ts` compares SHA-256 hashes using standard JavaScript `===` string equality:

```
return app.trigger_token_hash === incomingHash
```

While timing attacks on random token hashes have low practical exploitability (the token itself is high-entropy and the attacker needs many repeated attempts), constant-time comparison is the standard defense-in-depth practice for security-sensitive hash comparisons.

**Fix**: replace the `===` comparison with `crypto.timingSafeEqual()`. Since both values are hex-encoded SHA-256 digests (always 64 hex characters = 32 bytes), convert both to Buffers and compare:

```
crypto.timingSafeEqual(Buffer.from(storedHash, 'hex'), Buffer.from(incomingHash, 'hex'))
```

Guard against length mismatches (which would throw) by checking both buffers are 32 bytes before calling `timingSafeEqual`. If lengths differ, return false.

Add/update tests:
- `validateTriggerToken` returns true for the correct token
- `validateTriggerToken` returns false for an incorrect token
- `validateTriggerToken` returns false when stored hash is null
- Existing trigger token tests still pass

## Acceptance criteria

- [x] `validateTriggerToken` uses `crypto.timingSafeEqual()` via `constantTimeEqual()` instead of `===` for hash comparison
- [x] Length mismatch between stored and incoming hash is handled gracefully (returns false, does not throw)
- [x] Existing trigger token validation tests still pass (all 390 pass)

## Blocked by

None - can start immediately
