import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { masteryCard, propertyCard } from '../templates/reference.js';
import { weaponCard } from '../templates/weapon.js';
import { loadData } from './lib/data.mjs';

const usage = 'Usage: node tools/compile.mjs --card <ref> [--card <ref> ...] '
  + '[--show-weight-cost] [--no-reference-cards] [--out dist/cards/<name>.json]';

const cardTypes = new Map([
  ['weapon', { dataType: 'weapon', template: weaponCard }],
  ['property', { dataType: 'weapon-property', template: propertyCard }],
  ['mastery', { dataType: 'weapon-mastery', template: masteryCard }],
]);

const byName = (left, right) => left.name.localeCompare(right.name, 'en') || left.id.localeCompare(right.id, 'en');

export function cardSelectionName(refs) {
  return refs.map(ref => ref.endsWith(':*') ? ref.replace(':*', '-all') : ref.replace(':', '-')).join('-');
}

function resolveCardRef(ref, data) {
  const [type, id, ...rest] = ref.split(':');
  if (!type || !id || rest.length) throw new Error(`Invalid card reference ${JSON.stringify(ref)}. Expected <type>:<id>.`);
  const definition = cardTypes.get(type);
  if (!definition) throw new Error(`Unsupported card type ${JSON.stringify(type)}. Supported types: ${[...cardTypes.keys()].join(', ')}.`);

  const records = data.get(definition.dataType);
  if (id === '*' && type !== 'weapon') {
    return [...records.values()].sort(byName).map(record => ({ type, record }));
  }
  const record = records.get(id);
  if (!record) {
    const ids = [...records.keys()].sort().join(', ') || '(none)';
    throw new Error(`Unknown ${type} ID ${JSON.stringify(id)}. Valid ${type} IDs: ${ids}.`);
  }
  return [{ type, record }];
}

function weaponPropertyReferenceIds(weapon, properties) {
  const ids = weapon.properties.map(reference => typeof reference === 'string' ? reference : reference.id);
  // Range explains the two numbers carried by properties such as Thrown and Ammunition.
  if (ids.some(id => properties.get(id).params?.includes('range'))) ids.push('range');
  return ids;
}

// Accept resolved { type, record, count? } entries from either direct selections or deck files.
export function addReferenceCards(selection, data, { noReferenceCards = false } = {}) {
  const types = ['property', 'mastery'];
  const selectedIds = new Map(types.map(type => [type, new Set()]));
  const result = [];
  for (const entry of selection) {
    const ids = selectedIds.get(entry.type);
    if (!ids) {
      result.push(entry);
    } else if (!ids.has(entry.record.id)) {
      ids.add(entry.record.id);
      result.push({ type: entry.type, record: entry.record });
    }
  }
  if (noReferenceCards) return result;

  const properties = data.get('weapon-property');
  const required = new Map(types.map(type => [type, new Set()]));
  for (const { type, record } of selection) {
    if (type !== 'weapon') continue;
    for (const id of weaponPropertyReferenceIds(record, properties)) required.get('property').add(id);
    required.get('mastery').add(record.mastery);
  }
  for (const type of types) {
    const records = data.get(cardTypes.get(type).dataType);
    const missing = [...required.get(type)].filter(id => !selectedIds.get(type).has(id));
    const references = missing.map(id => {
      const record = records.get(id);
      if (!record) throw new Error(`Required ${type} reference ${JSON.stringify(id)} is missing from the data.`);
      return record;
    });
    for (const record of references.sort(byName)) result.push({ type, record });
  }
  return result;
}

export async function compileCards(refs, options = {}) {
  const { errors, warnings, byType } = await loadData(options.dataDir ?? 'data');
  for (const { message } of warnings) console.warn(`Warning: ${message}`);
  if (errors.length) throw new Error(errors.map(({ message }) => message).join('\n'));
  if (!refs.length) throw new Error('Expected at least one --card reference.');

  const selection = refs.flatMap(ref => resolveCardRef(ref, byType));
  return addReferenceCards(selection, byType, options)
    .map(({ type, record }) => cardTypes.get(type).template(record, byType, options));
}

async function main() {
  const { values } = parseArgs({
    options: {
      card: { type: 'string', multiple: true, default: [] },
      'show-weight-cost': { type: 'boolean' },
      'no-reference-cards': { type: 'boolean' },
      out: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }

  const deck = await compileCards(values.card, {
    showWeightCost: values['show-weight-cost'],
    noReferenceCards: values['no-reference-cards'],
  });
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
