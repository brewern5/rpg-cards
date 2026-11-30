export const cardSelector = '#output-container > page > .page-zoom > .card';

export async function inspectDeck(output, deck, options, { strictIcons = false } = {}) {
  await output.emulateMedia({ media: 'print' });
  // Copies occupy consecutive slots in the renderer's DOM order, including on mirrored backs.
  const sourceIndices = [];
  deck.forEach((card, index) => {
    for (let copy = 0; copy < (options.card_count || card.count || 1); copy++) {
      sourceIndices.push(index);
    }
  });

  return output.evaluate(async ({ sourceIndices, options, strictIcons }) => {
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
        // Padding has no source card.
        if (index === undefined) return;
        const face = isBack ? 'back' : 'front';

        function record(code, severity, message, overflowPx) {
          const key = `${index}:${face}:${code}`;
          const prior = findings.get(key);
          if (!prior || (overflowPx ?? 0) > (prior.overflowPx ?? 0)) {
            findings.set(key, { code, severity, index, face, message, overflowPx, domIndex: cardDomIndex });
          }
        }

        // Classic backs have CSS-based icons and no text to measure.
        if (isBack && !content) {
          if (strictIcons) {
            const icon = card.querySelector('.card-back-icon > [class^="icon-"]');
            const name = icon?.classList[0].slice('icon-'.length);
            if (name && getComputedStyle(icon).backgroundImage === 'none') {
              record('missing-icon', 'error', `icon ${JSON.stringify(name)} has no background image`);
            }
          }
          return;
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
        if (missingIcon) record('missing-icon', strictIcons ? 'error' : 'warning', 'icon has an empty data-src');
      });
    });

    return { fontAvailable, issues: [...findings.values()] };
  }, { sourceIndices, options, strictIcons });
}
