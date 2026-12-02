import { compare, hash } from 'bcryptjs';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { join } from 'node:path';
import { readSecretFromTerminal } from '../../bootstrap-admin-cli';
import { describe, expect, it } from 'vitest';
import { createLocalDatabase } from '../../database/database';
import { users } from '../../database/schema';
import {
  bootstrapInitialAdmin,
  runBootstrapAdminCli,
  type BootstrapPrompt,
} from './bootstrap-admin';

describe('local administrator bootstrap', () => {
  it('creates the only enabled personal administrator with a hashed strong password', async () => {
    const database = createLocalDatabase(':memory:');
    try {
      const result = await bootstrapInitialAdmin(database.db, {
        username: ' first.admin ',
        employeeId: ' TH001 ',
        name: '首位管理员',
        nameTh: '',
        password: 'StrongLocal#2026',
      });

      expect(result).toMatchObject({
        username: 'first.admin',
        employeeId: 'TH001',
        name: '首位管理员',
        nameTh: null,
        role: 'admin',
      });
      expect(result).not.toHaveProperty('password');
      expect(result).not.toHaveProperty('passwordHash');
      const stored = database.db.select().from(users).get();
      expect(stored).toMatchObject({ enabled: true, mustChangePassword: false, sessionVersion: 0 });
      expect(stored?.passwordHash).not.toBe('StrongLocal#2026');
      await expect(compare('StrongLocal#2026', stored?.passwordHash ?? '')).resolves.toBe(true);
    } finally {
      database.close();
    }
  });

  it('rejects weak passwords without creating an account', async () => {
    const database = createLocalDatabase(':memory:');
    try {
      await expect(bootstrapInitialAdmin(database.db, {
        username: 'admin1',
        employeeId: 'TH001',
        name: '管理员',
        nameTh: 'ผู้ดูแลระบบ',
        password: 'password',
      })).rejects.toThrow(/12.*uppercase.*lowercase.*number.*symbol/i);
      expect(database.db.select().from(users).all()).toEqual([]);
    } finally {
      database.close();
    }
  });

  it('refuses a second bootstrap without changing the existing administrator', async () => {
    const database = createLocalDatabase(':memory:');
    try {
      const first = await bootstrapInitialAdmin(database.db, {
        username: 'first', employeeId: 'TH001', name: '首位管理员', nameTh: 'ผู้ดูแลคนแรก', password: 'StrongLocal#2026',
      });
      const originalHash = database.db.select().from(users).get()?.passwordHash;

      await expect(bootstrapInitialAdmin(database.db, {
        username: 'second', employeeId: 'TH002', name: '第二管理员', nameTh: 'ผู้ดูแลคนที่สอง', password: 'AnotherStrong#2026',
      })).rejects.toThrow(/enabled personal administrator already exists/i);

      expect(database.db.select().from(users).all()).toHaveLength(1);
      expect(database.db.select().from(users).get()).toMatchObject({ id: first.id, passwordHash: originalHash });
    } finally {
      database.close();
    }
  });

  it('ignores disabled fixed legacy accounts when deciding whether bootstrap is allowed', async () => {
    const database = createLocalDatabase(':memory:');
    try {
      database.db.insert(users).values({
        id: '00000000-0000-4000-8000-000000000001',
        username: 'admin',
        employeeId: 'LOCAL-ADMIN',
        name: '本地管理员',
        role: 'admin',
        enabled: false,
        passwordHash: await hash('LegacyPassword#2026', 12),
      }).run();

      await expect(bootstrapInitialAdmin(database.db, {
        username: 'personal-admin', employeeId: 'TH001', name: '个人管理员', nameTh: '', password: 'StrongLocal#2026',
      })).resolves.toMatchObject({ username: 'personal-admin' });
      expect(database.db.select().from(users).all()).toHaveLength(2);
    } finally {
      database.close();
    }
  });

  it('uses secret prompts and never writes the password', async () => {
    const database = createLocalDatabase(':memory:');
    const answers = ['cli-admin', 'TH001', '命令行管理员', '', 'StrongLocal#2026', 'StrongLocal#2026'];
    const prompts: Array<{ message: string; secret: boolean }> = [];
    const prompt: BootstrapPrompt = async (message, options) => {
      prompts.push({ message, secret: options?.secret === true });
      return answers.shift() ?? '';
    };
    const output: string[] = [];
    try {
      await runBootstrapAdminCli(database.db, prompt, (message) => output.push(message));

      expect(prompts.slice(-2).every((entry) => entry.secret)).toBe(true);
      expect(output.join('\n')).toContain('cli-admin');
      expect(output.join('\n')).not.toContain('StrongLocal#2026');
      expect(output.join('\n')).not.toMatch(/password_hash|\$2[aby]\$/i);
    } finally {
      database.close();
    }
  });

  it('deletes whole Unicode graphemes and ignores split terminal escape sequences', async () => {
    class FakeTerminalInput extends EventEmitter {
      readonly isTTY = true;
      readonly rawModes: boolean[] = [];
      setRawMode(enabled: boolean): this { this.rawModes.push(enabled); return this; }
      setEncoding(): this { return this; }
      resume(): this { return this; }
      pause(): this { return this; }
    }
    class FakeTerminalOutput {
      readonly isTTY = true;
      readonly writes: string[] = [];
      write(value: string): boolean { this.writes.push(value); return true; }
    }
    const input = new FakeTerminalInput();
    const output = new FakeTerminalOutput();
    const result = readSecretFromTerminal('Password: ', input, output);

    input.emit('data', 'StrongPass12🙂é');
    input.emit('data', '\u001b');
    input.emit('data', '[D');
    input.emit('data', '\u007f\u007f\r');

    await expect(result).resolves.toBe('StrongPass12');
    expect(input.rawModes).toEqual([true, false]);
    expect(output.writes).toEqual(['Password: ', '\n']);
  });

  it('rejects piped secrets at the CLI boundary without echoing them', () => {
    const secret = 'PipedSecret#2026';
    const result = spawnSync(process.execPath, [join(process.cwd(), 'scripts', 'bootstrap-admin.mjs')], {
      encoding: 'utf8',
      input: `admin\nTH001\n管理员\n\n${secret}\n${secret}\n`,
    });
    const output = `${result.stdout}${result.stderr}`;

    expect(result.status).toBe(1);
    expect(output).toMatch(/interactive terminal.*required/i);
    expect(output).not.toContain(secret);
  });
});
