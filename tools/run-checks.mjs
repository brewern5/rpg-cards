import { spawnSync } from 'node:child_process';
import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { 'strict-icons': { type: 'boolean' } } });
const strict = values['strict-icons'];
const steps = [
  { tool: 'validate' },
  { tool: 'test-validate' },
  { report: 'sample', args: ['tools/fixtures/sample-deck.json', '--expect-overflow', 'Unspeakable Vessel'] },
  { report: 'dagger', args: ['--card', 'weapon:dagger'] },
  { report: 'dagger-weighted', args: ['--card', 'weapon:dagger', '--show-weight-cost'] },
  { report: 'references', args: ['--card', 'property:*', '--card', 'mastery:*'] },
  { tool: 'run-decks', report: 'decks', args: ['check'] },
  { report: 'weapons-weighted', args: ['--deck', 'decks/categories/simple-weapons.json', '--deck', 'decks/categories/martial-weapons.json', '--show-weight-cost'] },
  { report: 'armor-weighted', args: ['--deck', 'decks/categories/armor.json', '--show-weight-cost'] },
  { report: 'magic-items', args: ['--data', 'tools/fixtures/data-valid', '--card', 'magic-item:*'] },
];

async function main() {
  for (const { tool = 'check', report, args = [] } of steps) {
    const script = fileURLToPath(new URL(`${tool}.mjs`, import.meta.url));
    const flags = strict && report ? ['--strict-icons'] : [];
    const result = spawnSync(process.execPath, [script, ...args, ...flags], { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      process.exitCode = result.status ?? 1;
      return;
    }
    if (strict && report) await copyFile('dist/report/check.json', `dist/report/${report}.json`);
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
