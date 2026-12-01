import { magicItemSource } from '../compile.mjs';
import { inspectDeck } from './measure.mjs';

function withItemDiagnostics(result, sources, frontOnly) {
  const issues = result.issues.map(issue => {
    const source = sources[issue.index];
    if (!source || issue.severity !== 'error') return issue;
    const needsBack = frontOnly && issue.face === 'front' && issue.code === 'vertical-overflow';
    const suggestion = needsBack ? ' The effect needs a back page. Use --arrangement doublesided.' : '';
    return {
      ...issue,
      itemId: source.id,
      dataFile: source.file,
      message: `${issue.message} (magic item ${JSON.stringify(source.id)} in ${JSON.stringify(source.file)}).${suggestion}`,
    };
  });
  return { ...result, issues };
}

export async function renderWithFit(render, cards, printOptions, useOutput, measurementOptions) {
  // Compiled cards carry their source record in memory. Editor JSON stays editable and renders as supplied.
  const sources = cards.map(magicItemSource);
  const continued = new Set();
  const result = await render(cards, printOptions, async (output, options) => {
    const measured = await inspectDeck(output, cards, options, measurementOptions);
    const frontOnly = options.card_arrangement === 'front_only';
    if (!frontOnly) {
      for (const issue of measured.issues) {
        if (issue.face === 'front' && issue.code === 'vertical-overflow' && sources[issue.index]) {
          continued.add(issue.index);
        }
      }
    }
    if (!continued.size) return useOutput(output, cards, withItemDiagnostics(measured, sources, frontOnly));
  });
  if (!continued.size) return result;

  const fitted = cards.map((card, index) => continued.has(index) ? sources[index].frontBack() : card);
  return render(fitted, printOptions, async (output, options) => {
    const measured = await inspectDeck(output, fitted, options, measurementOptions);
    return useOutput(output, fitted, withItemDiagnostics(measured, sources, false));
  });
}
