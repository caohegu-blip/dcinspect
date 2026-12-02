import { randomUUID } from 'node:crypto';
import { hash } from 'bcryptjs';
import { and, eq, notInArray } from 'drizzle-orm';
import type { LocalDatabase } from '../../database/database';
import { users } from '../../database/schema';

export const LEGACY_SHARED_ACCOUNT_IDS = [
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
];

export interface BootstrapAdminInput {
  username: string;
  employeeId: string;
  name: string;
  nameTh: string;
  password: string;
}

export interface BootstrapAdminResult {
  id: string;
  username: string;
  employeeId: string;
  name: string;
  nameTh: string;
  role: 'admin';
}

export type BootstrapPrompt = (
  message: string,
  options?: { secret?: boolean },
) => Promise<string>;

function requireValue(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${label} is required.`);
  return trimmed;
}

export function validateBootstrapPassword(password: string): void {
  const valid = password.length >= 12
    && /[A-Z]/.test(password)
    && /[a-z]/.test(password)
    && /[0-9]/.test(password)
    && /[^A-Za-z0-9\s]/.test(password);
  if (!valid) {
    throw new Error('Password must be at least 12 characters and include uppercase, lowercase, number, and symbol characters.');
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Password must be at most 72 UTF-8 bytes.');
  }
}

export async function bootstrapInitialAdmin(
  db: LocalDatabase,
  input: BootstrapAdminInput,
): Promise<BootstrapAdminResult> {
  const username = requireValue(input.username, 'Username');
  const employeeId = requireValue(input.employeeId, 'Employee ID');
  const name = requireValue(input.name, 'Chinese name');
  const nameTh = requireValue(input.nameTh, 'Thai name');
  validateBootstrapPassword(input.password);
  const passwordHash = await hash(input.password, 12);
  const id = randomUUID();

  try {
    return db.transaction((tx) => {
      const existingAdmin = tx
        .select({ id: users.id })
        .from(users)
        .where(and(
          eq(users.role, 'admin'),
          eq(users.enabled, true),
          notInArray(users.id, LEGACY_SHARED_ACCOUNT_IDS),
        ))
        .get();
      if (existingAdmin) {
        throw new Error('An enabled personal administrator already exists. Bootstrap was not changed.');
      }
      if (tx.select({ id: users.id }).from(users).where(eq(users.username, username)).get()) {
        throw new Error('Username is already reserved. Choose a different username.');
      }
      if (tx.select({ id: users.id }).from(users).where(eq(users.employeeId, employeeId)).get()) {
        throw new Error('Employee ID is already reserved. Choose a different employee ID.');
      }

      tx.insert(users).values({
        id,
        username,
        employeeId,
        name,
        nameTh,
        passwordHash,
        role: 'admin',
        enabled: true,
        mustChangePassword: false,
        sessionVersion: 0,
      }).run();

      return { id, username, employeeId, name, nameTh, role: 'admin' };
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('users.username')) {
      throw new Error('Username is already reserved. Choose a different username.');
    }
    if (message.includes('users.employee_id')) {
      throw new Error('Employee ID is already reserved. Choose a different employee ID.');
    }
    throw error;
  }
}

export async function runBootstrapAdminCli(
  db: LocalDatabase,
  prompt: BootstrapPrompt,
  write: (message: string) => void,
): Promise<BootstrapAdminResult> {
  const username = await prompt('Username: ');
  const employeeId = await prompt('Employee ID: ');
  const name = await prompt('Chinese name: ');
  const nameTh = await prompt('Thai name: ');
  const password = await prompt('Password: ', { secret: true });
  const confirmation = await prompt('Confirm password: ', { secret: true });
  if (password !== confirmation) throw new Error('Password confirmation does not match.');

  const result = await bootstrapInitialAdmin(db, { username, employeeId, name, nameTh, password });
  write(`Administrator created: ${result.username} (${result.employeeId}).`);
  return result;
}
