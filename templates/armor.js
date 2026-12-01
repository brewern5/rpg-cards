import rules from '../data/shared/armor-rules.json' with { type: 'json' };
import { armorColor, cardText, sourceFooter } from './shared.js';

const icons = { light: 'leather-armor', medium: 'chain-mail', heavy: 'breastplate', shield: 'shield' };

export function armorCard(armor, _data, display = {}) {
  const { category, ac, strength, stealthDisadvantage, weight, cost } = armor;
  const { addDexterity, dexterityCap, don, doff } = rules.categories[category];
  const shield = category === 'shield';
  const subtitle = shield ? 'Shield' : `${category[0].toUpperCase()}${category.slice(1)} Armor`;
  const dexterity = addDexterity ? ' + Dexterity modifier' : '';
  const cap = dexterityCap === undefined ? '' : ` (max +${dexterityCap})`;
  const contents = [
    `subtitle | ${subtitle}`,
    `property | Armor Class | ${shield ? '+' : ''}${ac}${dexterity}${cap}`,
    `property | Don | ${don} | Doff | ${doff}`,
  ];
  if (strength !== undefined) contents.push(`property | Strength | ${strength}. ${rules.lowStrength}`);
  if (stealthDisadvantage) contents.push(`property | Stealth | ${rules.stealth}`);
  if (display.showWeightCost) {
    const pairs = [];
    if (weight !== undefined) pairs.push('Weight', cardText(armor, weight));
    if (cost !== undefined) pairs.push('Cost', cardText(armor, cost));
    if (pairs.length) contents.push(['property', ...pairs].join(' | '));
  }
  contents.push(`description | Training | ${shield ? rules.shieldTraining : rules.armorTraining}`, sourceFooter(armor.source));

  return {
    count: 1,
    title: cardText(armor, armor.name),
    color_front: armorColor,
    icon_front: icons[category],
    icon_back: icons[category],
    contents,
    tags: ['armor', category],
  };
}
