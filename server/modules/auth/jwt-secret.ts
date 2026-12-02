import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  closeSync,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { defaultDataDirectory } from '../../database/database';

const JWT_SECRET_FILE_NAME = 'jwt-secret';
const JWT_SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

// Node's POSIX file mode is not an access-control boundary on Windows.
// Verify the actual DACL using stable SIDs, including inherited entries.
const WINDOWS_ACL_CHECK = [
  '$ErrorActionPreference = "Stop"',
  '$paths = @($env:DCINSPECT_ACL_CHECK_DIRECTORY)',
  'if (Test-Path -LiteralPath $env:DCINSPECT_ACL_CHECK_FILE) { $paths += $env:DCINSPECT_ACL_CHECK_FILE }',
  '$self = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value',
  '$trusted = @($self, "S-1-5-18", "S-1-5-32-544", "S-1-3-0")',
  'foreach ($path in $paths) {',
  '  $acl = Get-Acl -LiteralPath $path',
  '  foreach ($rule in $acl.Access) {',
  '  if ($rule.AccessControlType -ne "Allow") { continue }',
  '  $sid = $rule.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value',
  '  if (($trusted -notcontains $sid) -and (($rule.FileSystemRights -band [System.Security.AccessControl.FileSystemRights]::ReadData) -ne 0)) { exit 2 }',
  '  }',
  '}',
  'exit 0',
].join('; ');

function verifyWindowsAcl(directory: string, file: string): void {
  if (process.platform !== 'win32') return;
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_ACL_CHECK], {
      env: { ...process.env, DCINSPECT_ACL_CHECK_DIRECTORY: directory, DCINSPECT_ACL_CHECK_FILE: file },
      windowsHide: true, timeout: 10_000, stdio: 'ignore',
    });
  } catch {
    throw new Error('JWT secret directory or file has unsafe Windows ACL permissions.');
  }
}

function isFileSystemError(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code;
}

function readPersistedSecret(path: string): string {
  if (!lstatSync(path).isFile()) {
    throw new Error('JWT secret path must be a regular file.');
  }
  const secret = readFileSync(path, 'utf8');
  if (!JWT_SECRET_PATTERN.test(secret)) {
    throw new Error('Persisted JWT secret is invalid.');
  }
  return secret;
}

function createPersistedSecret(path: string, directory: string): string {
  mkdirSync(directory, { recursive: true });
  const temporaryPath = join(directory, `.${JWT_SECRET_FILE_NAME}.${process.pid}.${randomUUID()}.tmp`);
  const generatedSecret = randomBytes(32).toString('base64url');
  let descriptor: number | undefined;

  try {
    descriptor = openSync(temporaryPath, 'wx', 0o600);
    writeFileSync(descriptor, generatedSecret, 'utf8');
    fsyncSync(descriptor);
    closeSync(descriptor);
    descriptor = undefined;

    try {
      linkSync(temporaryPath, path);
    } catch (error) {
      if (!isFileSystemError(error, 'EEXIST')) throw error;
    }
    return readPersistedSecret(path);
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
    rmSync(temporaryPath, { force: true });
  }
}

export function resolveJwtSecret(): string {
  const explicitSecret = process.env.DCINSPECT_JWT_SECRET;
  if (explicitSecret !== undefined) {
    if (explicitSecret.length === 0) throw new Error('DCINSPECT_JWT_SECRET must not be empty.');
    return explicitSecret;
  }

  const directory = defaultDataDirectory();
  const path = join(directory, JWT_SECRET_FILE_NAME);
  mkdirSync(directory, { recursive: true });
  verifyWindowsAcl(directory, path);
  try {
    return readPersistedSecret(path);
  } catch (error) {
    if (!isFileSystemError(error, 'ENOENT')) throw error;
  }
  return createPersistedSecret(path, directory);
}
