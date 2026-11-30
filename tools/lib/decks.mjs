import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';

const schemaFile = new URL('../../decks/schema/deck.schema.json', import.meta.url);
let validator;

export async function findDeckFiles(dir = 'decks') {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'schema') files.push(...await findDeckFiles(path));
    if (entry.isFile() && entry.name.endsWith('.json')) files.push(path);
  }
  return files.sort();
}

export async function readDeckSpec(file) {
  let deck;
  try {
    deck = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    throw new Error(`Could not read deck ${JSON.stringify(file)}: ${error.message}`);
  }
  validator ??= readFile(schemaFile, 'utf8').then(text => new Ajv2020({ allErrors: true }).compile(JSON.parse(text)));
  const validate = await validator;
  if (!validate(deck)) {
    throw new Error(validate.errors.map(error => {
      const key = error.params.missingProperty ?? error.params.additionalProperty;
      const path = key === undefined ? error.instancePath : `${error.instancePath}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
      return `Deck ${JSON.stringify(file)} at ${path || '/'}: ${error.message}`;
    }).join('\n'));
  }
  return deck;
}

export function cliPrintOverrides(values) {
  return {
    dataDir: values.data,
    preset: values.preset,
    arrangement: values.arrangement,
    showWeightCost: values['show-weight-cost'],
    noReferenceCards: values['no-reference-cards'],
  };
}
