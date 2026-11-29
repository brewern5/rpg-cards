import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { weaponCard } from '../templates/weapon.js';
import { loadData } from './lib/data.mjs';

const usage = 'Usage: node tools/compile.mjs --card weapon:dagger [--card ...] '
  + '[--show-weight-cost] [--out dist/cards/<name>.json]';

export function cardSelectionName(refs) {
  return refs.map(ref => ref.replace(':', '-')).join('-');
}

export async function compileCards(refs, options = {}) {
  const { errors, warnings, byType } = await loadData(options.dataDir ?? 'data');
  for (const { message } of warnings) console.warn(`Warning: ${message}`);
  if (errors.length) throw new Error(errors.map(({ message }) => message).join('\n'));
  if (!refs.length) throw new Error('Expected at least one --card reference.');

  const weapons = byType.get('weapon');
  const validIds = [...weapons.keys()].sort().join(', ') || '(none)';
  return refs.map(ref => {
    const [type, id, ...rest] = ref.split(':');
    if (!type || !id || rest.length) throw new Error(`Invalid card reference ${JSON.stringify(ref)}. Expected <type>:<id>.`);
    if (type !== 'weapon') {
      const ids = byType.get(type);
      const available = ids ? ` Valid ${type} IDs: ${[...ids.keys()].sort().join(', ') || '(none)'}.` : '';
      throw new Error(`Unsupported card type ${JSON.stringify(type)}.${available} Supported type: weapon. Valid weapon IDs: ${validIds}.`);
    }
    const weapon = weapons.get(id);
    if (!weapon) throw new Error(`Unknown weapon ID ${JSON.stringify(id)}. Valid weapon IDs: ${validIds}.`);
    return weaponCard(weapon, byType, options);
  });
}

async function main() {
  const { values } = parseArgs({
    options: {
      card: { type: 'string', multiple: true, default: [] },
      'show-weight-cost': { type: 'boolean' },
      out: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }

  const deck = await compileCards(values.card, { showWeightCost: values['show-weight-cost'] });
  const path = resolve(values.out ?? `dist/cards/${cardSelectionName(values.card)}.json`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(deck, null, 2)}\n`);
  console.log(`Wrote ${path}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(`Compilation failed: ${error.message}`);
    process.exitCode = 1;
  });
}
