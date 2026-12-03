import { createInterface } from 'node:readline/promises';
import { createLocalDatabase, defaultDataDirectory, defaultDatabasePath } from './database/database';
import { ensurePrivateDataDirectory } from './database/private-directory';
import { runBootstrapAdminCli, type BootstrapPrompt } from './modules/auth/bootstrap-admin';

function readVisible(message: string): Promise<string> {
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  return readline.question(message).finally(() => readline.close());
}

interface SecretTerminalInput {
  isTTY?: boolean;
  setRawMode?: (enabled: boolean) => unknown;
  setEncoding: (encoding: BufferEncoding) => unknown;
  resume: () => unknown;
  pause: () => unknown;
  on: (event: 'data', listener: (chunk: Buffer | string) => void) => unknown;
  off: (event: 'data', listener: (chunk: Buffer | string) => void) => unknown;
}

interface SecretTerminalOutput {
  isTTY?: boolean;
  write: (value: string) => unknown;
}

const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function removeLastGrapheme(value: string): string {
  const segments = Array.from(graphemeSegmenter.segment(value));
  return segments.slice(0, -1).map((entry) => entry.segment).join('');
}

export function readSecretFromTerminal(
  message: string,
  input: SecretTerminalInput = process.stdin,
  output: SecretTerminalOutput = process.stdout,
): Promise<string> {
  if (!input.isTTY || !output.isTTY || !input.setRawMode) {
    return Promise.reject(new Error('An interactive terminal is required; piped secrets are not accepted.'));
  }

  return new Promise((resolve, reject) => {
    let value = '';
    let escapeState: 'none' | 'escape' | 'csi' | 'ss3' = 'none';
    const setRawMode = input.setRawMode!.bind(input);
    const finish = (error?: Error) => {
      input.off('data', onData);
      setRawMode(false);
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
        if (escapeState === 'escape') {
          escapeState = character === '[' ? 'csi' : character === 'O' ? 'ss3' : 'none';
          continue;
        }
        if (escapeState === 'csi') {
          if (character >= '@' && character <= '~') escapeState = 'none';
          continue;
        }
        if (escapeState === 'ss3') {
          escapeState = 'none';
          continue;
        }
        if (character === '\u001b') {
          escapeState = 'escape';
        } else if (character === '\u0008' || character === '\u007f') {
          value = removeLastGrapheme(value);
        } else if (character >= ' ') {
          value += character;
        }
      }
    };

    output.write(message);
    input.setEncoding('utf8');
    setRawMode(true);
    input.resume();
    input.on('data', onData);
  });
}

async function main(): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('An interactive terminal is required; piped secrets are not accepted.');
  }

  ensurePrivateDataDirectory(defaultDataDirectory());
  const database = createLocalDatabase(defaultDatabasePath());
  const prompt: BootstrapPrompt = (message, options) => options?.secret
    ? readSecretFromTerminal(message)
    : readVisible(message);
  try {
    await runBootstrapAdminCli(database.db, prompt, (message) => console.log(message));
  } finally {
    database.close();
  }
}

if (require.main === module) {
  void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Administrator bootstrap failed.');
    process.exitCode = 1;
  });
}
