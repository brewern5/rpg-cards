import { spawnSync } from 'node:child_process';
import { basename, dirname, join, parse, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findDeckFiles } from './lib/decks.mjs';

function run(tool, args) {
  const script = fileURLToPath(new URL(`${tool}.mjs`, import.meta.url));
  const result = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = 1;
}

async function main() {
  const mode = process.argv[2];
  if (mode !== 'pdf' && mode !== 'check') throw new Error('Usage: node tools/run-decks.mjs pdf|check');
  const decks = await findDeckFiles();
  if (!decks.length) throw new Error('No deck files found in decks/.');
  if (mode === 'check') {
    run('check', decks.flatMap(file => ['--deck', file]));
    return;
  }

  const counts = new Map();
  for (const file of decks) {
    const name = basename(file).toLowerCase();
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  for (const file of decks) {
    const { name, base } = parse(file);
    const folder = counts.get(base.toLowerCase()) > 1 ? dirname(relative('decks', file)) : '';
    run('render', ['--deck', file, '--out', join('dist', 'pdf', folder, `${name}.pdf`)]);
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
