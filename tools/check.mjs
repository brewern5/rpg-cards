import { mkdir, writeFile } from 'node:fs/promises';
import { join, parse } from 'node:path';
import { parseArgs } from 'node:util';
import { cardSelectionName, compileCards, compileDeck } from './compile.mjs';
import { cliPrintOverrides } from './lib/decks.mjs';
import { renderWithFit } from './lib/fit.mjs';
import { cardSelector } from './lib/measure.mjs';
import { readDeck, readPrintOptions, withRenderer } from './lib/render-core.mjs';

const reportDir = 'dist/report';
const usage = 'Usage: node tools/check.mjs (<editor-deck.json> [more decks...] | --deck <file> [--deck <file> ...] | --card <ref> [--card <ref> ...]) '
  + '[--data <dir>] [--show-weight-cost] [--no-reference-cards] [--preset letter-poker-3x3] '
  + '[--arrangement doublesided|front_only] [--expect-overflow "<title>"]... [--strict-icons]';

function slug(value) {
  return value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 64);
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
      data: { type: 'string' },
      deck: { type: 'string', multiple: true, default: [] },
      'show-weight-cost': { type: 'boolean' },
      'no-reference-cards': { type: 'boolean' },
      'expect-overflow': { type: 'string', multiple: true, default: [] },
      'strict-icons': { type: 'boolean' },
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
        await renderWithFit(render, deck, printOptions, async (output, finalDeck, { fontAvailable, issues }) => {
          if (!fontAvailable && !warnedAboutFont) {
            warnedAboutFont = true;
            findings.push({ code: 'fallback-font', severity: 'warning', deckFile,
              message: 'The bundled fonts failed to load (Noto Sans). Overflow measurements depend on the fallback font.' });
          }
          const deckFindings = issues.map(issue => {
            const card = finalDeck[issue.index];
            const title = (issue.face === 'back' && card.back?.title) || card.title || 'Untitled';
            return { deckFile, title, ...issue };
          });
          findings.push(...deckFindings);
          await screenshotErrors(output, deckFile, deckFindings, usedPaths);
        }, { strictIcons: values['strict-icons'] });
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
