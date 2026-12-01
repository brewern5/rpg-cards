import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, parse, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { baseWeaponForItem, magicItemCard } from '../templates/magic-item.js';
import { masteryCard, propertyCard } from '../templates/reference.js';
import { inlineWeaponPropertyRules, weaponCard } from '../templates/weapon.js';
import { loadData, sourceFileForRecord } from './lib/data.mjs';
import { cliPrintOverrides, readDeckSpec } from './lib/decks.mjs';

const usage = 'Usage: node tools/compile.mjs (--deck <file> | --card <ref> [--card <ref> ...]) '
  + '[--data <dir>] [--show-weight-cost] [--no-reference-cards] [--out dist/cards/<name>.json]';

const cardTypes = new Map([
  ['weapon', { dataType: 'weapon', template: weaponCard }],
  ['property', { dataType: 'weapon-property', template: propertyCard }],
  ['mastery', { dataType: 'weapon-mastery', template: masteryCard }],
  ['magic-item', { dataType: 'magic-item', template: magicItemCard }],
]);
const magicItemSources = new WeakMap();

export function magicItemSource(card) {
  return magicItemSources.get(card);
}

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

function weaponPropertyReferenceIds(weapon) {
  const ids = weapon.properties.map(reference => typeof reference === 'string' ? reference : reference.id);
  // Range explains the two numbers carried by properties such as Thrown and Ammunition.
  if (weapon.properties.some(reference => typeof reference === 'object' && Object.hasOwn(reference, 'range'))) ids.push('range');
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

  const required = new Map(types.map(type => [type, new Set()]));
  for (const { type, record } of selection) {
    const weapon = type === 'weapon' ? record : type === 'magic-item' ? baseWeaponForItem(record, data) : undefined;
    if (!weapon) continue;
    for (const id of weaponPropertyReferenceIds(weapon)) {
      if (type === 'magic-item' || !inlineWeaponPropertyRules.has(id)) required.get('property').add(id);
    }
    if (type === 'magic-item') required.get('mastery').add(weapon.mastery);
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

async function readGameData(dir) {
  const { errors, warnings, byType } = await loadData(dir ?? 'data');
  for (const { message } of warnings) console.warn(`Warning: ${message}`);
  if (errors.length) throw new Error(errors.map(({ message }) => message).join('\n'));
  return byType;
}

function renderSelection(selection, data, options) {
  return addReferenceCards(selection, data, options).map(({ type, record, count = 1 }) => {
    const card = { ...cardTypes.get(type).template(record, data, options), count };
    if (type === 'magic-item') {
      magicItemSources.set(card, {
        id: record.id,
        file: sourceFileForRecord(record),
        frontBack: () => ({ ...magicItemCard(record, data, options, 'front-back'), count }),
      });
    }
    return card;
  });
}

function resolveEntry(entry, data) {
  if (typeof entry === 'string') return resolveCardRef(entry, data);
  if (entry.ref !== undefined) return resolveCardRef(entry.ref, data).map(match => ({ ...match, count: entry.count }));

  const type = entry.select;
  const kind = cardTypes.get(type);
  if (!kind) throw new Error(`Unknown select type ${JSON.stringify(type)}.`);
  const filters = Object.entries(entry.where);
  const records = [...data.get(kind.dataType).values()].filter(record =>
    filters.every(([key, value]) => Object.hasOwn(record, key) && isDeepStrictEqual(record[key], value)));
  if (!records.length) throw new Error(`Select ${JSON.stringify(type)} with ${JSON.stringify(entry.where)} matched no records.`);
  return records.sort(byName).map(record => ({ type, record }));
}

export function resolveDeckSelection(deck, file, data) {
  const selection = [];
  const counted = new Map();
  deck.cards.forEach((entry, index) => {
    try {
      for (const { type, record, count = 1 } of resolveEntry(entry, data)) {
        if (type !== 'weapon' && type !== 'magic-item') {
          selection.push({ type, record });
          continue;
        }
        const key = `${type}:${record.id}`;
        const existing = counted.get(key);
        if (!existing) {
          const selected = { type, record, count };
          selection.push(selected);
          counted.set(key, selected);
        } else if (entry.select === undefined) {
          const total = existing.count + count;
          if (!Number.isSafeInteger(total)) throw new Error(`Combined count for ${JSON.stringify(record.id)} is too large.`);
          existing.count = total;
        }
      }
    } catch (error) {
      throw new Error(`Deck ${JSON.stringify(file)} (${JSON.stringify(deck.name)}) at /cards/${index}: ${error.message}`);
    }
  });
  if (!selection.length) throw new Error(`Deck ${JSON.stringify(file)} (${JSON.stringify(deck.name)}) selected no cards.`);
  return selection;
}

export async function compileCards(refs, options = {}) {
  const data = await readGameData(options.dataDir);
  if (!refs.length) throw new Error('Expected at least one --card reference.');
  const selection = refs.flatMap(ref => resolveCardRef(ref, data));
  return renderSelection(selection, data, options);
}

export async function compileDeck(deckFile, overrides = {}) {
  const deck = await readDeckSpec(deckFile);
  const data = await readGameData(overrides.dataDir);
  const selection = resolveDeckSelection(deck, deckFile, data);
  const print = deck.print ?? {};
  const options = {
    preset: overrides.preset ?? print.preset,
    arrangement: overrides.arrangement ?? print.arrangement,
    showWeightCost: overrides.showWeightCost ?? print.show_weight_cost ?? false,
    noReferenceCards: overrides.noReferenceCards ?? (print.reference_cards === false),
  };
  return { cards: renderSelection(selection, data, options), print: options };
}

async function main() {
  const { values } = parseArgs({
    options: {
      card: { type: 'string', multiple: true, default: [] },
      deck: { type: 'string' },
      data: { type: 'string' },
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

  if (values.deck !== undefined && values.card.length) throw new Error('--deck cannot be combined with --card.');
  const overrides = cliPrintOverrides(values);
  const cards = values.deck !== undefined
    ? (await compileDeck(values.deck, overrides)).cards
    : await compileCards(values.card, overrides);
  const name = values.deck !== undefined ? parse(values.deck).name : cardSelectionName(values.card);
  const path = resolve(values.out ?? `dist/cards/${name}.json`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(cards, null, 2)}\n`);
  console.log(`Wrote ${path}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(`Compilation failed: ${error.message}`);
    process.exitCode = 1;
  });
}
