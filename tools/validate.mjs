import { parseArgs } from 'node:util';
import { resolveDeckSelection } from './compile.mjs';
import { loadData } from './lib/data.mjs';
import { findDeckFiles, readDeckSpec } from './lib/decks.mjs';
import { readPrintOptions } from './lib/render-core.mjs';

const usage = 'Usage: node tools/validate.mjs [--data <dir>] [--decks <dir>]';

async function main() {
  const { values } = parseArgs({
    options: {
      data: { type: 'string' },
      decks: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }

  const { errors, warnings, byType } = await loadData(values.data ?? 'data');
  const diagnostics = [
    ...errors.map(entry => ({ ...entry, severity: 'error' })),
    ...warnings.map(entry => ({ ...entry, severity: 'warning' })),
  ].sort((left, right) => left.order - right.order);
  for (const { severity, message } of diagnostics) {
    if (severity === 'error') console.error(`Error: ${message}`);
    else console.warn(`Warning: ${message}`);
  }

  const deckDir = values.decks ?? (values.data === undefined ? 'decks' : undefined);
  let deckErrors = 0;
  if (deckDir !== undefined && !errors.length) {
    const files = await findDeckFiles(deckDir);
    for (const file of files) {
      try {
        const deck = await readDeckSpec(file);
        resolveDeckSelection(deck, file, byType);
        if (deck.print?.preset !== undefined) {
          try {
            await readPrintOptions(deck.print.preset);
          } catch (error) {
            throw new Error(`Deck ${JSON.stringify(file)} at /print/preset: ${error.message}`);
          }
        }
      } catch (error) {
        for (const line of error.message.split('\n')) console.error(`Error: ${line}`);
        deckErrors++;
      }
    }
    if (!deckErrors) console.log(`Validated ${files.length} deck ${files.length === 1 ? 'file' : 'files'}.`);
  }

  if (errors.length || deckErrors) {
    process.exitCode = 1;
    console.log(`Data validation failed (${errors.length + deckErrors} errors, ${warnings.length} warnings).`);
  } else {
    const count = [...byType.values()].reduce((total, records) => total + records.size, 0);
    console.log(`Validated ${count} records (${warnings.length} warnings).`);
  }
}

main().catch(error => {
  console.error(`Data validation failed: ${error.message}`);
  process.exitCode = 1;
});
