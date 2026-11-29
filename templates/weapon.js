import { weaponColor } from './shared.js';

const weaponIcons = { melee: 'plain-dagger', ranged: 'bow-arrow' };

function titleCase(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function cardText(record, value) {
  const text = String(value);
  if (text.includes('|')) throw new Error(`Record ${JSON.stringify(record.id)} contains a pipe (|) in card text.`);
  return text;
}

export function weaponCard(weapon, data, display = {}) {
  const title = cardText(weapon, weapon.name);
  const damage = cardText(weapon, `${weapon.damage} ${titleCase(weapon.damageType)}`);
  const mastery = data.get('weapon-mastery').get(weapon.mastery);
  const masteryName = cardText(mastery, mastery.name);
  const footer = weapon.source === 'srd52' ? 'footer | SRD 5.2' : 'footer | Homebrew';

  const properties = weapon.properties.map(reference => {
    const id = typeof reference === 'string' ? reference : reference.id;
    const property = data.get('weapon-property').get(id);
    const name = cardText(property, property.name);
    const params = (property.params ?? []).map(param => cardText(weapon, reference[param]));
    return {
      summary: params.length ? `${name} (${params.join('; ')})` : name,
      description: `description | ${name} | ${cardText(property, property.text)}`,
    };
  });

  const contents = [
    `subtitle | ${titleCase(weapon.category)} ${titleCase(weapon.kind)} Weapon`,
    `property | Damage | ${damage}`,
    `property | Properties | ${properties.map(property => property.summary).join(', ') || '—'}`,
    `property | Mastery | ${masteryName}`,
  ];
  if (display.showWeightCost) {
    const pairs = [];
    if (weapon.weight !== undefined) pairs.push('Weight', cardText(weapon, weapon.weight));
    if (weapon.cost !== undefined) pairs.push('Cost', cardText(weapon, weapon.cost));
    if (pairs.length) contents.push(['property', ...pairs].join(' | '));
  }
  contents.push('rule', `section | Mastery: ${masteryName}`, `text | ${cardText(mastery, mastery.text)}`, footer);

  return {
    count: 1,
    title,
    color_front: weaponColor,
    icon_front: weaponIcons[weapon.kind],
    contents,
    back_type: 'front',
    back: {
      title: `${title}: Properties`,
      color_front: weaponColor,
      contents: [...properties.map(property => property.description), footer],
    },
  };
}
