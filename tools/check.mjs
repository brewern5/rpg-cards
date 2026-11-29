import { mkdir, writeFile } from 'node:fs/promises';
import { join, parse } from 'node:path';
import { parseArgs } from 'node:util';
import { cardSelectionName, compileCards, compileDeck } from './compile.mjs';
import { cliPrintOverrides } from './lib/decks.mjs';
import { readDeck, readPrintOptions, withRenderer } from './lib/render-core.mjs';

const reportDir = 'dist/report';
const cardSelector = '#output-container > page > .page-zoom > .card';
const usage = 'Usage: node tools/check.mjs (<editor-deck.json> [more decks...] | --deck <file> [--deck <file> ...] | --card <ref> [--card <ref> ...]) '
  + '[--show-weight-cost] [--no-reference-cards] [--preset letter-poker-3x3] '
  + '[--arrangement doublesided|front_only] [--expect-overflow "<title>"]...';

function slug(value) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64);
}

async function inspectDeck(output, deck, options) {
  await output.emulateMedia({ media: 'print' });
  // Copies occupy consecutive slots in the renderer's DOM order, including on mirrored backs.
  const sourceIndices = [];
  deck.forEach((card, index) => {
    for (let copy = 0; copy < (options.card_count || card.count || 1); copy++) {
      sourceIndices.push(index);
    }
  });

  return output.evaluate(async ({ sourceIndices, options }) => {
    // check() can return true for a missing family when Chromium can use a fallback.
    const font = '12px "Noto Sans"';
    const notoSans = await document.fonts.load(font).catch(() => []);
    const fontAvailable = notoSans.length > 0 && document.fonts.check(font);
    const findings = new Map();
    const cardsPerPage = options.page_rows * options.page_columns;
    const duplex = options.card_arrangement === 'doublesided';
    const pages = document.querySelectorAll('#output-container > page');
    let domIndex = 0;

    pages.forEach((page, pageIndex) => {
      const isBack = duplex && pageIndex % 2 === 1;
      const sheet = duplex ? Math.floor(pageIndex / 2) : pageIndex;
      const pageBox = page.getBoundingClientRect();

      page.querySelectorAll(':scope > .page-zoom > .card').forEach((card, slot) => {
        const cardDomIndex = domIndex++;
        const index = sourceIndices[sheet * cardsPerPage + slot];
        const content = card.querySelector(':scope > .card-content > .card-content-container');
        // Padding has no source card. Only a custom front-style back has a content container.
        if (index === undefined || (isBack && !content)) return;
        const face = isBack ? 'back' : 'front';

        function record(code, severity, message, overflowPx) {
          const key = `${index}:${face}:${code}`;
          const prior = findings.get(key);
          if (!prior || (overflowPx ?? 0) > (prior.overflowPx ?? 0)) {
            findings.set(key, { code, severity, index, face, message, overflowPx, domIndex: cardDomIndex });
          }
        }

        if (content) {
          const excess = content.scrollHeight - content.clientHeight;
          if (excess > 1) record('vertical-overflow', 'error', `text overflows by ${excess} px`, excess);
          if (content.classList.contains('auto-fit-font-size') && getComputedStyle(content).fontSize === '7px') {
            record('auto-fit-floor', 'warning', 'auto-fit reached its 7 px minimum');
          }
        }

        const header = card.querySelector(':scope > .card-content > .card-header');
        if (header) {
          // Long nowrap titles can expand a flex child past the header. Check both boxes.
          const titleBoxes = [header, ...header.querySelectorAll('.card-title')];
          const width = Math.max(0, ...titleBoxes.map(box => box.scrollWidth - box.clientWidth));
          const height = Math.max(0, ...titleBoxes.map(box => box.scrollHeight - box.clientHeight));
          if (width || height) {
            record('title-overflow', 'error', `title or header overflows by ${width} px horizontally and ${height} px vertically`, Math.max(width, height));
          }
        }

        const box = card.getBoundingClientRect();
        const offPage = Math.max(pageBox.left - box.left, box.right - pageBox.right,
          pageBox.top - box.top, box.bottom - pageBox.bottom);
        if (offPage > 0.5) {
          record('off-page', 'error', `card extends ${offPage.toFixed(2)} px beyond the page`, offPage);
        }

        const missingIcon = [...card.querySelectorAll('[data-onload="fix-icon-size"]')]
          .some(icon => icon.getAttribute('data-src') === '');
        if (missingIcon) record('missing-icon', 'warning', 'icon has an empty data-src');
      });
    });

    return { fontAvailable, issues: [...findings.values()] };
  }, { sourceIndices, options });
}

async function screenshotErrors(output, deckFile, findings, usedPaths) {
  const deckName = slug(parse(deckFile).name) || 'deck';
  const screenshots = new Map();
  for (const finding of findings) {
    const { domIndex, severity, index, face, title } = finding;
    if (severity === 'error') {
      const key = `${index}:${face}`;
      if (!screenshots.has(key)) {
        const suffix = face === 'back' ? '-back' : '';
        const base = join(reportDir, `${deckName}-${index}-${slug(String(title)) || 'untitled'}${suffix}`);
        let path = `${base}.png`;
        for (let copy = 2; usedPaths.has(path); copy++) path = `${base}-${copy}.png`;
        usedPaths.add(path);
        const element = await output.locator(cardSelector).nth(domIndex).elementHandle();
        try {
          await element.screenshot({ path });
        } finally {
          await element.dispose();
        }
        screenshots.set(key, path);
      }
      finding.screenshot = screenshots.get(key);
    }
  }
}

function printFinding({ deckFile, title, index, face, severity, message, expected }) {
  const deck = deckFile ? `${JSON.stringify(deckFile)} ` : '';
  const card = index === undefined ? '' : `[index ${index}] ${JSON.stringify(title)}${face === 'back' ? ' (back)' : ''} `;
  console.log(`${severity === 'error' ? 'Error' : 'Warning'}: ${deck}${card}${message.split('\n', 1)[0]}${expected ? ' (expected)' : ''}`);
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      preset: { type: 'string' },
      arrangement: { type: 'string' },
      card: { type: 'string', multiple: true, default: [] },
      deck: { type: 'string', multiple: true, default: [] },
      'show-weight-cost': { type: 'boolean' },
      'no-reference-cards': { type: 'boolean' },
      'expect-overflow': { type: 'string', multiple: true, default: [] },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  const refs = values.card;
  const specs = values.deck;
  const sources = [refs, specs, positionals].filter(entries => entries.length).length;
  if (sources !== 1) {
    throw new Error(`Expected editor JSON files, --deck files, or one or more --card references.\n${usage}`);
  }
  if (positionals.length && values['show-weight-cost']) throw new Error('--show-weight-cost requires --card or --deck.');
  if (positionals.length && values['no-reference-cards']) throw new Error('--no-reference-cards requires --card or --deck.');

  const overrides = cliPrintOverrides(values);
  const decks = [];
  if (refs.length) {
    decks.push({ deckFile: `${cardSelectionName(refs)}.json`, cards: await compileCards(refs, overrides) });
  } else {
    for (const deckFile of specs) decks.push({ deckFile, isSpec: true });
    for (const deckFile of positionals) decks.push({ deckFile });
  }
  const directPrint = specs.length ? undefined : await readPrintOptions(overrides.preset, overrides.arrangement);
  const expected = new Set(values['expect-overflow']);
  const findings = [];
  const usedPaths = new Set();
  let warnedAboutFont = false;
  await mkdir(reportDir, { recursive: true });

  await withRenderer(async render => {
    for (const { deckFile, cards, isSpec } of decks) {
      try {
        if (isSpec) console.log(`Checking deck ${JSON.stringify(deckFile)}.`);
        const compiled = isSpec ? await compileDeck(deckFile, overrides) : undefined;
        const deck = compiled?.cards ?? cards ?? await readDeck(deckFile);
        const printOptions = directPrint ?? await readPrintOptions(compiled.print.preset, compiled.print.arrangement);
        await render(deck, printOptions, async (output, options) => {
          const { fontAvailable, issues } = await inspectDeck(output, deck, options);
          if (!fontAvailable && !warnedAboutFont) {
            warnedAboutFont = true;
            findings.push({ code: 'fallback-font', severity: 'warning', deckFile,
              message: 'The bundled fonts failed to load (Noto Sans). Overflow measurements depend on the fallback font.' });
          }
          const deckFindings = issues.map(issue => {
            const card = deck[issue.index];
            const title = (issue.face === 'back' && card.back?.title) || card.title || 'Untitled';
            return { deckFile, title, ...issue };
          });
          findings.push(...deckFindings);
          await screenshotErrors(output, deckFile, deckFindings, usedPaths);
        });
      } catch (error) {
        findings.push({ code: 'deck-check-failed', severity: 'error', deckFile, message: error.message });
      }
    }
  });

  const unmatched = new Set(expected);
  for (const finding of findings) {
    if (finding.code === 'vertical-overflow' && expected.has(finding.title)) {
      finding.expected = true;
      unmatched.delete(finding.title);
    }
  }
  for (const title of unmatched) {
    findings.push({ code: 'expected-overflow-not-found', severity: 'error', title,
      message: `Expected vertical overflow for ${JSON.stringify(title)} but found none` });
  }

  const report = findings.map(({ domIndex, ...finding }) => finding);
  await writeFile(join(reportDir, 'check.json'), `${JSON.stringify({ findings: report }, null, 2)}\n`);
  findings.forEach(printFinding);
  const failed = findings.some(finding => finding.severity === 'error' && !finding.expected);
  console.log(`Overflow check ${failed ? 'failed' : 'passed'}. See ${reportDir}/check.json.`);
  if (failed) process.exitCode = 1;
}

main().catch(error => {
  console.error(`Overflow check failed: ${error.message}`);
  process.exitCode = 1;
});
