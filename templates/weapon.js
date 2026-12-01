import { cardText, sourceFooter, weaponColor } from './shared.js';

const weaponIcons = { melee: 'plain-dagger', ranged: 'bow-arrow' };

function titleCase(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function weaponStats(weapon, data) {
  const damage = cardText(weapon, `${weapon.damage} ${titleCase(weapon.damageType)}`);
  const mastery = data.get('weapon-mastery').get(weapon.mastery);
  const masteryName = cardText(mastery, mastery.name);

  const properties = weapon.properties.map(reference => {
    const id = typeof reference === 'string' ? reference : reference.id;
    const property = data.get('weapon-property').get(id);
    const name = cardText(property, property.name);
    const keys = new Set([...(property.params ?? []), ...(property.optionalParams ?? [])]);
    const params = [...keys].filter(param => Object.hasOwn(reference, param)).map(param => cardText(weapon, reference[param]));
    return params.length ? `${name} (${params.join('; ')})` : name;
  });

  return [
    `property | Damage | ${damage}`,
    `property | Properties | ${properties.join(', ') || '—'}`,
    `property | Mastery | ${masteryName}`,
  ];
}

export function weaponCard(weapon, data, display = {}) {
  const title = cardText(weapon, weapon.name);
  const contents = [
    `subtitle | ${titleCase(weapon.category)} ${titleCase(weapon.kind)} Weapon`,
    ...weaponStats(weapon, data),
  ];
  if (display.showWeightCost) {
    const pairs = [];
    if (weapon.weight !== undefined) pairs.push('Weight', cardText(weapon, weapon.weight));
    if (weapon.cost !== undefined) pairs.push('Cost', cardText(weapon, weapon.cost));
    if (pairs.length) contents.push(['property', ...pairs].join(' | '));
  }
  contents.push('rule', sourceFooter(weapon.source));

  return {
    count: 1,
    title,
    color_front: weaponColor,
    icon_front: weaponIcons[weapon.kind],
    icon_back: weaponIcons[weapon.kind],
    contents,
    tags: ['weapon', weapon.category],
  };
}
