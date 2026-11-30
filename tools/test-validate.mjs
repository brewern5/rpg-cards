import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const validator = fileURLToPath(new URL('validate.mjs', import.meta.url));
const fixtures = new URL('fixtures/', import.meta.url);
const invalidCases = [
  ['unknown-property', /weapons\.json" \["fixture-weapon"\] \/0\/properties\/0: unknown weapon property "nonexistent"/],
  ['missing-thrown-range', /weapons\.json" \["fixture-weapon"\] \/0\/properties\/0: missing required parameter "range" for property "thrown"/],
  ['duplicate-id', /custom[/\\]+weapon-masteries\.json" \["nick"\] \/0\/id: duplicate id "nick".*srd52[/\\]+weapon-masteries\.json/],
  ['disallowed-tag', /magic-items\.json" \["fixture-item"\] \/0\/effect: only <b>, <i> and <br> tags are allowed \(found "<script>"\)/],
  ['wrong-source', /magic-items\.json" \["fixture-item"\] \/0\/source: source must be "homebrew" in custom\//],
  ['bonus-without-base', /magic-items\.json" \["missing-base"\] \/0\/base: must have property base when property bonus is present/],
];

function validateFixture(relativePath, flag = '--data') {
  const dir = fileURLToPath(new URL(relativePath, fixtures));
  const result = spawnSync(process.execPath, [validator, flag, dir], { encoding: 'utf8' });
  if (result.error) throw result.error;
  return result;
}

for (const [name, errorPattern] of invalidCases) {
  const { status, stderr, stdout } = validateFixture(`data-invalid/${name}/`);
  assert.equal(status, 1, `${name}\n${stdout}${stderr}`);
  const errors = stderr.split('\n').filter(line => line.startsWith('Error: '));
  assert.equal(errors.length, 1, `${name}\n${stderr}`);
  assert.match(errors[0], errorPattern, name);
  console.log(`Passed ${name}.`);
}

const { status, stderr, stdout } = validateFixture('data-valid/');
assert.equal(status, 0, `${stdout}${stderr}`);
assert.match(stdout, /Validated 9 records \(0 warnings\)\./);
console.log('Passed data-valid with a homebrew item based on the SRD dagger.');

const unknownDeck = validateFixture('decks-invalid/', '--decks');
assert.equal(unknownDeck.status, 1, `${unknownDeck.stdout}${unknownDeck.stderr}`);
assert.match(unknownDeck.stderr, /unknown-ref\.json" \("Unknown weapon fixture"\) at \/cards\/1: Unknown weapon ID "nonexistent"/);
console.log('Passed invalid deck with an unknown weapon ref.');

const validDeck = validateFixture('decks-valid/', '--decks');
assert.equal(validDeck.status, 0, `${validDeck.stdout}${validDeck.stderr}`);
assert.match(validDeck.stdout, /Validated 1 deck file\./);
console.log('Passed valid deck with all three entry kinds.');
