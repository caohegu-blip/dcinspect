import { randomBytes, randomUUID } from 'node:crypto';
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
import { ensurePrivateDataDirectory } from '../../database/private-directory';

const JWT_SECRET_FILE_NAME = 'jwt-secret';
const JWT_SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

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
  ensurePrivateDataDirectory(directory, path);
  try {
    return readPersistedSecret(path);
  } catch (error) {
    if (!isFileSystemError(error, 'ENOENT')) throw error;
  }
  return createPersistedSecret(path, directory);
}
