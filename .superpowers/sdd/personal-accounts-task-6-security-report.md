# Personal accounts task 6 security evidence

## JWT secret hardening

- RED: `npm test -- server/modules/auth/jwt-secret.spec.ts` failed because `AuthModule` still exposed the known `change-me-in-local-environment` fallback; the expanded suite then failed all 8 cases before `jwt-secret.ts` existed.
- GREEN: a 32-byte base64url secret is generated once per data directory and atomically published with a mode-0600 temporary file plus hard link. Existing malformed/non-regular/unreadable state fails startup; an explicit non-empty `DCINSPECT_JWT_SECRET` remains authoritative.
- Windows multiprocess evidence: four simultaneous Vitest processes converged on one complete persisted secret; only SHA-256 digests were exchanged by workers, so test output did not expose the secret.
- Operations: the generated `jwt-secret` lives beside `dcinspect.sqlite`, is created with mode `0600`, and must be backed up/restored with the database or existing sessions will be invalidated. On hosts without `DCINSPECT_DATA_DIR`/`LOCALAPPDATA`, the existing database fallback is under `process.cwd()/dcinspect`; deployment should set a protected data directory and must never add runtime data to source control.
- Verification: focused auth/JWT suite passed (17 passed, 1 worker harness intentionally skipped); `npm run type:check:server` passed.
