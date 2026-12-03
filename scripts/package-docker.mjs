import { readFileSync, readdirSync, mkdirSync, writeFileSync, rmSync, lstatSync, existsSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const check = args.at(-1) === '--check';
if (check) args.pop();
if (args.length !== 0 && (args.length !== 2 || args[0] !== '--root')) {
  throw new Error('Usage: node scripts/package-docker.mjs [--root <source-directory>] [--check]');
}
const root = realpathSync(resolve(args[1] ?? projectRoot));
const bundle = resolve(root, 'docker-deploy');
const archive = resolve(root, 'dcinspect-docker.zip');
if (bundle !== join(root, 'docker-deploy') || archive !== join(root, 'dcinspect-docker.zip')) {
  throw new Error('Unexpected bundle output path');
}
for (const output of [bundle, archive]) {
  if (existsSync(output) && lstatSync(output).isSymbolicLink()) {
    throw new Error(`Refusing to replace symlink: ${output}`);
  }
}

const rootFiles = [
  '.dockerignore', '.swcrc', 'Dockerfile', 'README.md', 'compose.yaml',
  'nest-cli.json', 'package.json', 'package-lock.json', 'postcss.config.js',
  'tailwind.config.ts', 'tsconfig.app.json', 'tsconfig.json', 'tsconfig.node.json', 'vite.config.ts',
];
const excludedDirectories = new Set(['node_modules', 'dist', 'build', 'uploads', 'localdata', 'tmp', 'temp', 'coverage']);
const files = new Map();

function include(path) {
  const name = path.split('/').at(-1);
  if (name.startsWith('.') || name.endsWith('.spec.ts') || name.endsWith('.e2e-spec.ts') || name.endsWith('.tsbuildinfo')) return false;
  if (/\.sqlite(?:-|$|\.)|^jwt-secret(?:$|\.)|\.(?:log|db|pem|key)$/i.test(name)) return false;
  if (path.startsWith('client/')) return /\.(?:ts|tsx|css|html|svg|png|jpe?g|webp|ico|json)$/i.test(name);
  if (path.startsWith('server/')) return /\.(?:ts|json)$/i.test(name);
  if (path.startsWith('shared/')) return /\.(?:ts|json)$/i.test(name);
  return false;
}

function collect(directory) {
  for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (entry.isSymbolicLink()) throw new Error(`Refusing to package symlink: ${path}`);
    if (entry.isDirectory()) {
      if (!entry.name.startsWith('.') && !excludedDirectories.has(entry.name)) collect(path);
    } else if (entry.isFile() && include(path)) {
      files.set(path, readFileSync(join(root, path)));
    }
  }
}
for (const name of rootFiles) files.set(name, readFileSync(join(root, name)));
for (const directory of ['client', 'server', 'shared']) collect(directory);
files.set('scripts/bootstrap-admin.mjs', readFileSync(join(root, 'scripts/bootstrap-admin.mjs')));

// Read all inputs before replacing managed outputs. ZIP metadata is fixed for byte-for-byte reproducibility.
const zipFiles = {};
for (const [name, contents] of [...files].sort(([a], [b]) => a.localeCompare(b, 'en'))) {
  zipFiles[`docker-deploy/${name}`] = [contents, { mtime: new Date('1980-01-01T00:00:00Z'), level: 6 }];
}
const zip = zipSync(zipFiles);
if (check) {
  const found = new Map();
  function inspect(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) throw new Error(`Snapshot contains symlink: ${entry.name}`);
      const path = join(dir, entry.name);
      if (entry.isDirectory()) inspect(path);
      else found.set(relative(bundle, path).split(sep).join('/'), readFileSync(path));
    }
  }
  if (!existsSync(bundle) || !existsSync(archive)) throw new Error('Deployment bundle is missing; run npm run package:docker');
  inspect(bundle);
  if (found.size !== files.size || [...files].some(([name, bytes]) => !found.get(name)?.equals(bytes)) || !readFileSync(archive).equals(zip)) {
    throw new Error('Deployment bundle is stale; run npm run package:docker');
  }
  console.log(`Deployment bundle matches ${files.size} source files`);
} else {
  rmSync(bundle, { recursive: true, force: true });
  rmSync(archive, { force: true });
  mkdirSync(bundle, { recursive: true });
  for (const [name, contents] of files) {
    const dest = join(bundle, name);
    if (relative(bundle, dest).startsWith(`..${sep}`)) throw new Error(`Unexpected input path: ${name}`);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, contents);
  }
  writeFileSync(archive, zip);
  console.log(`Packaged ${files.size} files in ${bundle} and ${archive}`);
}
