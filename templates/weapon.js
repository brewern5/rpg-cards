import { cardText, sourceFooter, weaponColor } from './shared.js';

const weaponIcons = { melee: 'plain-dagger', ranged: 'bow-arrow' };
export const inlineWeaponPropertyRules = new Map([['finesse', 'choose STR or DEX for both rolls']]);

function titleCase(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function propertyId(reference) {
  return typeof reference === 'string' ? reference : reference.id;
}

function weaponRolls(weapon) {
  // SRD 5.2 pp. 7, 16, 89–90 inform these formulas.
  const finesse = weapon.properties.some(reference => propertyId(reference) === 'finesse');
  const ability = finesse ? '(STR or DEX) mod' : `${weapon.kind === 'melee' ? 'STR' : 'DEX'} mod`;
  const versatile = weapon.properties.find(reference => propertyId(reference) === 'versatile');
  const baseDamage = cardText(weapon, weapon.damage);
  const damage = versatile ? `${baseDamage} (${cardText(weapon, versatile.damage)} in two-handed melee)` : baseDamage;
  const damageFormula = /^\d+$/.test(baseDamage) && !versatile ? `${damage} (fixed)` : `${damage} + ${ability}`;
  const damageType = cardText(weapon, titleCase(weapon.damageType));
  return [
    `property | Attack | d20 + ${ability} + prof. bonus (if proficient)`,
    `property | Damage | ${damageFormula} (${damageType})`,
  ];
}

function weaponPropertyLine(weapon, data, showFinesseRule = false) {
  const properties = weapon.properties.map(reference => {
    const id = propertyId(reference);
    const property = data.get('weapon-property').get(id);
    const name = cardText(property, property.name);
    const inlineRule = showFinesseRule && inlineWeaponPropertyRules.get(id);
    if (inlineRule) return `${name} (${inlineRule})`;
    const keys = new Set([...(property.params ?? []), ...(property.optionalParams ?? [])]);
    const params = [...keys].filter(param => Object.hasOwn(reference, param)).map(param => cardText(weapon, reference[param]));
    return params.length ? `${name} (${params.join('; ')})` : name;
  });
  return `property | Properties | ${properties.join(', ') || '—'}`;
}

export function weaponStats(weapon, data) {
  const damage = cardText(weapon, `${weapon.damage} ${titleCase(weapon.damageType)}`);
  const mastery = data.get('weapon-mastery').get(weapon.mastery);
  const masteryName = cardText(mastery, mastery.name);

  return [
    `property | Damage | ${damage}`,
    weaponPropertyLine(weapon, data),
    `property | Mastery | ${masteryName}`,
  ];
}

export function weaponCard(weapon, data, display = {}) {
  const title = cardText(weapon, weapon.name);
  const contents = [
    `subtitle | ${titleCase(weapon.category)} ${titleCase(weapon.kind)} Weapon`,
    ...weaponRolls(weapon),
    weaponPropertyLine(weapon, data, true),
  ];
  if (display.showWeightCost) {
    const pairs = [];
    if (weapon.weight !== undefined) pairs.push('Weight', cardText(weapon, weapon.weight));
    if (weapon.cost !== undefined) pairs.push('Cost', cardText(weapon, weapon.cost));
    if (pairs.length) contents.push(['property', ...pairs].join(' | '));
  }
  const mastery = data.get('weapon-mastery').get(weapon.mastery);
  contents.push(`description | ${cardText(mastery, mastery.name)} (requires Weapon Mastery) | ${cardText(mastery, mastery.text)}`,
    sourceFooter(weapon.source));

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
