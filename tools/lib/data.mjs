import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';

const schemaFiles = new Map([
  ['weapon-properties.json', 'weapon-property'],
  ['weapon-masteries.json', 'weapon-mastery'],
  ['weapons.json', 'weapon'],
  ['armor.json', 'armor'],
  ['spells.json', 'spell'],
  ['magic-items.json', 'magic-item'],
]);
const schemaDir = new URL('../../data/schema/', import.meta.url);
const sourceFiles = new WeakMap();

export function sourceFileForRecord(record) {
  return sourceFiles.get(record);
}

async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

function pointerPart(key) {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

function schemaPath(error) {
  const key = error.params.missingProperty ?? error.params.additionalProperty;
  return key === undefined ? error.instancePath : `${error.instancePath}/${pointerPart(key)}`;
}

function checkText(entry, field, report, text = entry.record[field]) {
  if (text === undefined) return;
  const tags = text.matchAll(/<[a-z/!?][^>]*(?:>|$)/gi);
  for (const [tag] of tags) {
    if (!/^(?:<\/?[bi]\s*>|<br\s*\/?>)$/i.test(tag)) {
      report('error', entry, `/${field}`, `only <b>, <i> and <br> tags are allowed (found ${JSON.stringify(tag)})`);
      break;
    }
  }
  if (/\bTODO\b/.test(text)) report('warning', entry, `/${field}`, 'TODO in rules text');
}

function checkWeapon(entry, properties, masteries, report) {
  const { record } = entry;
  record.properties.forEach((reference, index) => {
    const path = `/properties/${index}`;
    const { id, ...values } = typeof reference === 'string' ? { id: reference } : reference;
    const property = properties.get(id);
    if (!property) {
      report('error', entry, path, `unknown weapon property ${JSON.stringify(id)}`);
      return;
    }
    const required = property.record.params ?? [];
    const declared = [...required, ...(property.record.optionalParams ?? [])];
    for (const key of Object.keys(values)) {
      if (!declared.includes(key)) {
        report('error', entry, `${path}/${pointerPart(key)}`, `undeclared parameter ${JSON.stringify(key)} for property ${JSON.stringify(id)}`);
      }
    }
    for (const key of required) {
      if (!Object.hasOwn(values, key)) {
        report('error', entry, path, `missing required parameter ${JSON.stringify(key)} for property ${JSON.stringify(id)}`);
      }
    }
  });
  if (!masteries.has(record.mastery)) {
    report('error', entry, '/mastery', `unknown weapon mastery ${JSON.stringify(record.mastery)}`);
  }
}

export async function loadData(dataDir) {
  const errors = [];
  const warnings = [];
  let order = 0;
  const report = (severity, entry, path, message) => {
    const id = entry.record?.id;
    const recordId = typeof id === 'string' ? ` [${JSON.stringify(id)}]` : '';
    const pointer = entry.index === undefined ? '/' : `/${entry.index}${path}`;
    const line = `${JSON.stringify(entry.file)}${recordId} ${pointer}: ${message}`;
    const diagnostics = severity === 'error' ? errors : warnings;
    diagnostics.push({ message: line, order: order++ });
  };
  const ajv = new Ajv2020({ allErrors: true });
  const schemas = new Map();
  const recordsByType = new Map();
  for (const [filename, type] of schemaFiles) {
    const schema = await readJson(new URL(`${type}.schema.json`, schemaDir));
    schemas.set(filename, ajv.compile(schema));
    recordsByType.set(filename, new Map());
  }

  const entries = [];
  let foundDirectory = false;
  for (const [folder, source] of [['srd52', 'srd52'], ['custom', 'homebrew']]) {
    const dir = join(dataDir, folder);
    let files;
    try {
      files = await readdir(dir);
      foundDirectory = true;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        foundDirectory = true;
        report('error', { file: dir }, '', `could not read directory: ${error.message}`);
      }
      continue;
    }

    for (const filename of files.filter(name => name.endsWith('.json')).sort()) {
      const file = join(dir, filename);
      const validate = schemas.get(filename);
      if (!validate) {
        report('error', { file }, '', 'unknown data file name');
        continue;
      }

      let records;
      try {
        records = await readJson(file);
      } catch (error) {
        report('error', { file }, '', `could not read JSON: ${error.message}`);
        continue;
      }
      if (!Array.isArray(records)) {
        report('error', { file }, '', 'expected an array of records');
        continue;
      }

      const recordsOfType = recordsByType.get(filename);
      records.forEach((record, index) => {
        const entry = { file, filename, index, record };
        if (!validate(record)) {
          for (const error of validate.errors) report('error', entry, schemaPath(error), error.message);
          return;
        }

        if (record.source !== source) {
          report('error', entry, '/source', `source must be ${JSON.stringify(source)} in ${folder}/`);
        }
        const prior = recordsOfType.get(record.id);
        if (prior) {
          report('error', entry, '/id', `duplicate id ${JSON.stringify(record.id)}. First defined in ${prior.file} at /${prior.index}/id`);
        } else {
          recordsOfType.set(record.id, entry);
          sourceFiles.set(record, file);
        }
        entries.push(entry);
      });
    }
  }

  if (!foundDirectory) {
    report('error', { file: dataDir }, '', 'no srd52/ or custom/ data directory found');
  }

  const properties = recordsByType.get('weapon-properties.json');
  const masteries = recordsByType.get('weapon-masteries.json');
  const weapons = recordsByType.get('weapons.json');
  for (const entry of entries) {
    checkText(entry, 'text', report);
    if (entry.filename === 'spells.json') {
      entry.record.effect.forEach((text, index) => checkText(entry, `effect/${index}`, report, text));
    } else {
      checkText(entry, 'effect', report);
    }
    if (entry.filename === 'weapons.json') checkWeapon(entry, properties, masteries, report);
    const base = entry.record.base;
    if (base !== undefined && !weapons.has(base.slice('weapon:'.length))) {
      report('error', entry, '/base', `unknown base weapon ${JSON.stringify(base)}`);
    }
  }
  const byType = new Map();
  for (const [filename, type] of schemaFiles) {
    const records = recordsByType.get(filename);
    byType.set(type, new Map([...records].map(([id, entry]) => [id, entry.record])));
  }
  return { errors, warnings, byType };
}
