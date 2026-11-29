import { parseArgs } from 'node:util';
import { loadData } from './lib/data.mjs';

const usage = 'Usage: node tools/validate.mjs [--data <dir>]';

async function main() {
  const { values } = parseArgs({
    options: {
      data: { type: 'string', default: 'data' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }

  const { errors, warnings, byType } = await loadData(values.data);
  const diagnostics = [
    ...errors.map(entry => ({ ...entry, severity: 'error' })),
    ...warnings.map(entry => ({ ...entry, severity: 'warning' })),
  ].sort((left, right) => left.order - right.order);
  for (const { severity, message } of diagnostics) {
    if (severity === 'error') console.error(`Error: ${message}`);
    else console.warn(`Warning: ${message}`);
  }

  if (errors.length) {
    process.exitCode = 1;
    console.log(`Data validation failed (${errors.length} errors, ${warnings.length} warnings).`);
  } else {
    const count = [...byType.values()].reduce((total, records) => total + records.size, 0);
    console.log(`Validated ${count} records (${warnings.length} warnings).`);
  }
}

main().catch(error => {
  console.error(`Data validation failed: ${error.message}`);
  process.exitCode = 1;
});
