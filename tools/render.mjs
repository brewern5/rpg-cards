import { mkdir } from 'node:fs/promises';
import { dirname, parse, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { cardSelectionName, cardSource, compileCards, compileDeck } from './compile.mjs';
import { cliPrintOverrides } from './lib/decks.mjs';
import { renderWithFit } from './lib/fit.mjs';
import { readDeck, readPrintOptions, withRenderer } from './lib/render-core.mjs';

const usage = 'Usage: node tools/render.mjs (<editor-deck.json> | --deck <file> | --card <ref> [--card <ref> ...]) '
  + '[--data <dir>] [--show-weight-cost] [--no-reference-cards] [--preset letter-poker-3x3] '
  + '[--out dist/pdf/<deckname>.pdf] [--arrangement doublesided|front_only]';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      preset: { type: 'string' },
      out: { type: 'string' },
      arrangement: { type: 'string' },
      card: { type: 'string', multiple: true, default: [] },
      deck: { type: 'string' },
      data: { type: 'string' },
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
  const spec = values.deck;
  const sources = Number(Boolean(refs.length)) + Number(spec !== undefined) + Number(Boolean(positionals.length));
  if (sources !== 1 || positionals.length > 1) {
    throw new Error(`Expected one editor JSON file, --deck, or one or more --card references.\n${usage}`);
  }
  if (positionals.length && values['show-weight-cost']) throw new Error('--show-weight-cost requires --card or --deck.');
  if (positionals.length && values['no-reference-cards']) throw new Error('--no-reference-cards requires --card or --deck.');

  const [deckFile] = positionals;
  const overrides = cliPrintOverrides(values);
  const { cards, print } = spec !== undefined ? await compileDeck(spec, overrides) : {
    cards: refs.length ? await compileCards(refs, overrides) : await readDeck(deckFile),
    print: overrides,
  };
  const printOptions = await readPrintOptions(print.preset, print.arrangement);
  const name = refs.length ? cardSelectionName(refs) : parse(spec ?? deckFile).name;
  const path = resolve(values.out ?? `dist/pdf/${name}.pdf`);
  const savePdf = async output => {
    await mkdir(dirname(path), { recursive: true });
    await output.pdf({ path, preferCSSPageSize: true, printBackground: true });
  };
  await withRenderer(async render => {
    if (!cards.some(cardSource)) return render(cards, printOptions, savePdf);

    return renderWithFit(render, cards, printOptions, (output, fitted, { issues }) => {
      const errors = issues.filter(issue => issue.severity === 'error' && cardSource(cards[issue.index]));
      if (errors.length) {
        throw new Error(errors.map(issue => {
          const card = fitted[issue.index];
          const title = issue.face === 'back' ? card.back.title : card.title;
          return `${JSON.stringify(title)} ${issue.message}`;
        }).join('\n'));
      }
      return savePdf(output);
    });
  });
  console.log(`Wrote ${path}`);
}

main().catch(error => {
  console.error(`PDF generation failed: ${error.message}`);
  process.exitCode = 1;
});
