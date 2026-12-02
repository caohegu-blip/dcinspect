# Personal accounts task 6 security evidence

## JWT secret hardening

- RED: `npm test -- server/modules/auth/jwt-secret.spec.ts` failed because `AuthModule` still exposed the known `change-me-in-local-environment` fallback; the expanded suite then failed all 8 cases before `jwt-secret.ts` existed.
- GREEN: a 32-byte base64url secret is generated once per data directory and atomically published with a mode-0600 temporary file plus hard link. Existing malformed/non-regular/unreadable state fails startup; an explicit non-empty `DCINSPECT_JWT_SECRET` remains authoritative.
- Windows multiprocess evidence: four simultaneous Vitest processes converged on one complete persisted secret; only SHA-256 digests were exchanged by workers, so test output did not expose the secret.
- Operations: the generated `jwt-secret` lives beside `dcinspect.sqlite`, is created with mode `0600`, and must be backed up/restored with the database or existing sessions will be invalidated. On hosts without `DCINSPECT_DATA_DIR`/`LOCALAPPDATA`, the existing database fallback is under `process.cwd()/dcinspect`; deployment should set a protected data directory and must never add runtime data to source control.
- Verification: focused auth/JWT suite passed (17 passed, 1 worker harness intentionally skipped); `npm run type:check:server` passed.

## Review follow-up

- Review identified that `0600` alone does not protect a Windows signing key and the fallback runtime directory was not ignored by Git. Added `.gitignore` rules for the exact `jwt-secret` basename anywhere and `/dcinspect/`; the JWT test suite checks those patterns and checks that no signing key is tracked in the Git index. A forced add is still possible and there is no installed pre-commit or CI hook in this repository; verify the index before push. A proposed change to the package's precommit command was denied by the session permission policy, so no hook was altered.
- On Windows, startup checks both the data directory and an existing key file's actual DACL using PowerShell and stable SID identities. Read access by identities beyond the current user, SYSTEM, local Administrators and Creator Owner fails closed. This is the Windows confidentiality boundary; the `0600` creation mode applies on POSIX only. The explicit `DCINSPECT_JWT_SECRET` environment override avoids file storage.
- RED → GREEN: a temporary directory granted `Everyone` read access was accepted before the ACL check (1 failing test) and rejected afterward (1 passing test). An existing key file granted `Everyone` read passed its regression, failed when file validation was temporarily removed, then passed after restoration. Restart/install tests needed 15-second deadlines and the four-process worker needed 30 seconds because a Windows PowerShell ACL verification takes seconds. Focused JWT suite: 11 passed, 1 worker harness skipped before the file-ACL test; the file-ACL regression passed separately. The complete test suite is rerun after all changes.
