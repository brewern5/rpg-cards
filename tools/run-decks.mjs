import { spawnSync } from 'node:child_process';
import { basename, dirname, join, parse, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { findDeckFiles } from './lib/decks.mjs';

function run(tool, args) {
  const script = fileURLToPath(new URL(`${tool}.mjs`, import.meta.url));
  const result = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = 1;
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { 'strict-icons': { type: 'boolean' } },
  });
  const [mode] = positionals;
  if (positionals.length !== 1 || (mode !== 'check' && (mode !== 'pdf' || values['strict-icons']))) {
    throw new Error('Usage: node tools/run-decks.mjs pdf | check [--strict-icons]');
  }
  const decks = await findDeckFiles();
  if (!decks.length) throw new Error('No deck files found in decks/.');
  if (mode === 'check') {
    const args = decks.flatMap(file => ['--deck', file]);
    if (values['strict-icons']) args.push('--strict-icons');
    run('check', args);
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
