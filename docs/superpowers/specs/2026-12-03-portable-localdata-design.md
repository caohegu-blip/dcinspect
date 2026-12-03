# Portable localdata storage and one-time migration

Date: 2026-12-03
Status: approved in conversation; written contract for local verification

## Goal and boundaries

When launched from the repository root, keep the SQLite database, protected image uploads, and persisted JWT signing key in a sibling `localdata` directory (`../localdata`). Do not embed the current machine's absolute path. On Linux/container installations, `DCINSPECT_DATA_DIR` points at a persistent mounted volume; the override governs all three resources and must be set consistently for bootstrap and server processes. Preserve the existing accounts, tasks, photos, and login signing key when moving from the current Windows `%LOCALAPPDATA%/dcinspect` directory. Keep the old directory unchanged as rollback material. The user's pre-existing `package-lock.json` change is outside scope.

## Resolution and runtime behavior

- A single `defaultDataDirectory()` rejects an explicitly empty `DCINSPECT_DATA_DIR`, resolves a nonempty relative override against the current working directory (absolute values remain absolute), and otherwise resolves the sibling `../localdata` from the application's working directory. The supported local start/build/bootstrap commands run from the repository root; documentation explains the working-directory assumption and the container override.
- SQLite uses `<dataDir>/dcinspect.sqlite`; the signing key uses `<dataDir>/jwt-secret`; file uploads use `<dataDir>/uploads`. Retain the authenticated `/api/files/:name` endpoint and file-name validation. No public directory or login credential is added.
- Protect newly created POSIX data directories and uploads with owner-only permissions; reject existing data directories/mounts that permit group or other users to read or write, with guidance to fix ownership/mode rather than silently changing a pre-existing mount. On Windows, use a restricted DACL on the new data directory before copying the signing key; the existing JWT resolver continues to reject broadly readable directories/files. No hard-coded Windows account, path, or container path appears in production source.

## One-time migration and rollback

- Confirm the target does not already contain user data; do not overwrite a pre-existing `localdata`. Confirm the application has no writer using the current database. Copy rather than move.
- Use SQLite's online backup API, not a plain copy of the `.sqlite` main file, so rows still present in the source WAL are included. Stage the database, signing key, and uploads in a new restricted sibling directory. Verify source/target SQLite integrity and schema version, table counts, image file names/counts and file bytes, and signing-key bytes before activating `localdata`. On the same filesystem rename the staging directory to `localdata` only after all checks pass.
- If copying or verification fails, leave the source untouched and do not change the runtime path. After success, leave `%LOCALAPPDATA%/dcinspect` untouched. Avoid copying SQLite `-wal`/`-shm` sidecars into the target; the backup API makes a complete new database. Do not print or commit passwords, JWT material, database contents, or photos.

## Verification and deployment

- Test path resolution with and without the override, empty/relative override behavior, DB/JWT/upload co-location, and auth-protected image upload/download across restart. Test source WAL inclusion and non-destructive migration with a temporary SQLite fixture. Build and run the local app against the migrated data to check login, record counts, and a protected photo; verify the old directory remains available.
- Document PowerShell commands that use the same directory for bootstrap/start and a Linux container example using `DCINSPECT_DATA_DIR` with a persistent volume. Container data permissions must grant the service account access without making the signing key or photos world-readable. Do not change unrelated Docker/CI setup unless needed for an existing deployment mechanism.
