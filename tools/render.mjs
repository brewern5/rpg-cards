import { mkdir } from 'node:fs/promises';
import { dirname, parse, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { cardSelectionName, compileCards } from './compile.mjs';
import { readDeck, readPrintOptions, withRenderer } from './lib/render-core.mjs';

const usage = 'Usage: node tools/render.mjs (<deck.json> | --card <ref> [--card <ref> ...]) '
  + '[--show-weight-cost] [--no-reference-cards] [--preset letter-poker-3x3] [--out dist/pdf/<deckname>.pdf] [--arrangement doublesided|front_only]';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      preset: { type: 'string', default: 'letter-poker-3x3' },
      out: { type: 'string' },
      arrangement: { type: 'string' },
      card: { type: 'string', multiple: true, default: [] },
      'show-weight-cost': { type: 'boolean' },
      'no-reference-cards': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  const refs = values.card;
  if (refs.length ? positionals.length : positionals.length !== 1) {
    throw new Error(`Expected one deck JSON file or one or more --card references.\n${usage}`);
  }
  if (values['show-weight-cost'] && !refs.length) throw new Error('--show-weight-cost requires --card.');
  if (values['no-reference-cards'] && !refs.length) throw new Error('--no-reference-cards requires --card.');

  const printOptions = await readPrintOptions(values.preset, values.arrangement);
  const [deckFile] = positionals;
  const deck = refs.length
    ? await compileCards(refs, {
      showWeightCost: values['show-weight-cost'],
      noReferenceCards: values['no-reference-cards'],
    })
    : await readDeck(deckFile);
  const name = refs.length ? cardSelectionName(refs) : parse(deckFile).name;
  const path = resolve(values.out ?? `dist/pdf/${name}.pdf`);
  await withRenderer(render => render(deck, printOptions, async output => {
    await mkdir(dirname(path), { recursive: true });
    await output.pdf({ path, preferCSSPageSize: true, printBackground: true });
  }));
  console.log(`Wrote ${path}`);
}

main().catch(error => {
  console.error(`PDF generation failed: ${error.message}`);
  process.exitCode = 1;
});
