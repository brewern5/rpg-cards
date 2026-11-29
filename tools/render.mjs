import { mkdir } from 'node:fs/promises';
import { dirname, parse, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { readDeck, readPrintOptions, withRenderer } from './lib/render-core.mjs';

const usage = 'Usage: node tools/render.mjs <deck.json> [--preset letter-poker-3x3] '
  + '[--out dist/pdf/<deckname>.pdf] [--arrangement doublesided|front_only]';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      preset: { type: 'string', default: 'letter-poker-3x3' },
      out: { type: 'string' },
      arrangement: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  if (positionals.length !== 1) throw new Error(`Expected one deck JSON file.\n${usage}`);

  const printOptions = await readPrintOptions(values.preset, values.arrangement);
  const [deckFile] = positionals;
  const deck = await readDeck(deckFile);
  const path = resolve(values.out ?? `dist/pdf/${parse(deckFile).name}.pdf`);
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
