import { createInterface } from 'node:readline/promises';
import { createLocalDatabase, defaultDatabasePath } from './database/database';
import { runBootstrapAdminCli, type BootstrapPrompt } from './modules/auth/bootstrap-admin';

function readVisible(message: string): Promise<string> {
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  return readline.question(message).finally(() => readline.close());
}

function readSecret(message: string): Promise<string> {
  if (!process.stdin.isTTY || !process.stdout.isTTY || !process.stdin.setRawMode) {
    return Promise.reject(new Error('An interactive terminal is required; piped secrets are not accepted.'));
  }

  return new Promise((resolve, reject) => {
    let value = '';
    const input = process.stdin;
    const output = process.stdout;
    const finish = (error?: Error) => {
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      output.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: Buffer | string) => {
      for (const character of chunk.toString()) {
        if (character === '\u0003') {
          finish(new Error('Bootstrap cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish();
          return;
        }
        if (character === '\u0008' || character === '\u007f') {
          value = value.slice(0, -1);
        } else if (character >= ' ') {
          value += character;
        }
      }
    };

    output.write(message);
    input.setEncoding('utf8');
    input.setRawMode(true);
    input.resume();
    input.on('data', onData);
  });
}

async function main(): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('An interactive terminal is required; piped secrets are not accepted.');
  }

  const database = createLocalDatabase(defaultDatabasePath());
  const prompt: BootstrapPrompt = (message, options) => options?.secret
    ? readSecret(message)
    : readVisible(message);
  try {
    await runBootstrapAdminCli(database.db, prompt, (message) => console.log(message));
  } finally {
    database.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Administrator bootstrap failed.');
  process.exitCode = 1;
});
