export const weaponColor = 'dimgray';
export const armorColor = 'darkslategray';
export const classFeatureColor = 'maroon';
export const propertyColor = 'darkslateblue';
export const masteryColor = 'darkgreen';
export const magicItemColor = 'midnightblue';

export function cardText(record, value) {
  const text = String(value);
  if (text.includes('|')) throw new Error(`Record ${JSON.stringify(record.id)} contains a pipe (|) in card text.`);
  return text;
}

export function sourceFooter(source) {
  return source === 'srd52' ? 'footer | SRD 5.2' : 'footer | Homebrew';
}
