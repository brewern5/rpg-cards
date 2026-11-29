import { once } from 'node:events';
import { access, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import httpServer from 'http-server';
import { chromium } from 'playwright';

const generatorRoot = new URL('../../generator/', import.meta.url);
const presetsFile = new URL('./print-presets.json', import.meta.url);

async function readJson(path, description) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    throw new Error(`Could not read ${description}: ${error.message}`);
  }
}

async function openPage(context, url) {
  const page = await context.newPage();
  const response = await page.goto(url);
  if (!response?.ok()) {
    throw new Error(`Could not load ${url} (HTTP ${response?.status() ?? 'unknown'}).`);
  }
  return page;
}

async function renderDeck(context, baseUrl, deck, preset, overrides) {
  const editor = await openPage(context, `${baseUrl}/index.html`);
  const rendered = await editor.evaluate(({ deck, preset, overrides }) => {
    const options = { ...default_card_options(), ...preset, ...overrides };
    const cards = legacy_card_data(deck);
    const renderIcon = window.card_element_icon;

    // Add deck context to the renderer's existing error for unknown icons.
    window.card_element_icon = (card, options) => {
      try {
        return renderIcon(card, options);
      } catch (error) {
        const index = cards.findIndex(entry => entry === card || entry.back === card);
        const title = cards[index]?.title || card.title || 'Untitled';
        const position = index >= 0 ? ` (#${index + 1})` : '';
        throw new Error(`Could not render icons for card ${JSON.stringify(title)}${position}: ${error.message}`);
      }
    };
    try {
      return { ...card_pages_generate_html(cards, options), options };
    } finally {
      window.card_element_icon = renderIcon;
    }
  }, { deck, preset, overrides });
  await editor.close();

  const output = await openPage(context, `${baseUrl}/output.html`);
  await output.evaluate(async ({ style, html, pages, options }) => {
    await new Promise((done) => insertCards(style, html, done));
    if (options.crop_marks) cropMarks(pages, options);
    await document.fonts.ready;
  }, rendered);

  return { output, options: rendered.options };
}

export async function readPrintOptions(presetName = 'letter-poker-3x3', arrangement) {
  const presets = await readJson(presetsFile, 'print presets');
  if (!Object.hasOwn(presets, presetName)) {
    throw new Error(`Unknown preset ${JSON.stringify(presetName)}. Choose ${Object.keys(presets).join(' or ')}.`);
  }
  const overrides = {};
  if (arrangement !== undefined) {
    if (!['doublesided', 'front_only'].includes(arrangement)) {
      throw new Error('Expected --arrangement doublesided or front_only.');
    }
    overrides.card_arrangement = arrangement;
  }
  return { preset: presets[presetName], overrides };
}

export async function readDeck(deckFile) {
  const deck = await readJson(deckFile, `deck ${JSON.stringify(deckFile)}`);
  if (!Array.isArray(deck) || !deck.length || deck.some(card => !card || typeof card !== 'object' || Array.isArray(card))) {
    throw new Error(`Deck ${JSON.stringify(deckFile)} must be a non-empty JSON array of cards.`);
  }
  return deck;
}

export async function withRenderer(run) {
  try {
    await access(new URL('css/icons.css', generatorRoot));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    console.warn('Warning: generator/css/icons.css is missing. Run npm run build to generate the icons.');
  }

  const server = httpServer.createServer({ root: fileURLToPath(generatorRoot) });
  const host = '127.0.0.1';
  const listening = once(server.server, 'listening');
  server.listen(0, host);
  await listening;
  try {
    const baseUrl = `http://${host}:${server.server.address().port}`;
    const browser = await chromium.launch();
    try {
      return await run(async (deck, { preset, overrides }, useOutput) => {
        const context = await browser.newContext();
        try {
          const { output, options } = await renderDeck(context, baseUrl, deck, preset, overrides);
          return await useOutput(output, options);
        } finally {
          await context.close();
        }
      });
    } finally {
      await browser.close();
    }
  } finally {
    await promisify(server.server.close.bind(server.server))();
  }
}
