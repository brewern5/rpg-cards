import { cardText, magicItemColor, sourceFooter } from './shared.js';
import { weaponStats } from './weapon.js';

export function baseWeaponForItem(item, data) {
  return item.base === undefined ? undefined : data.get('weapon').get(item.base.slice('weapon:'.length));
}

function titleCase(value) {
  return value.toLowerCase().replace(/\b[a-z]/g, letter => letter.toUpperCase());
}

export function magicItemCard(item, data, _display, layout = 'front') {
  const title = cardText(item, item.name);
  const base = baseWeaponForItem(item, data);
  const type = titleCase(cardText(item, item.type));
  const baseName = base ? ` (${cardText(base, base.name)})` : '';
  const rarity = titleCase(item.rarity);
  const attunement = typeof item.attunement === 'string' ? ` ${cardText(item, item.attunement)}` : '';
  const requirement = item.attunement !== false ? ` (Requires Attunement${attunement})` : '';
  const contents = [`subtitle | ${type}${baseName}, ${rarity}${requirement}`];
  if (base) contents.push(...weaponStats(base, data));
  if (item.bonus !== undefined) contents.push(`property | Bonus | +${item.bonus}`);

  const effect = [`text | ${cardText(item, item.effect)}`];
  if (item.charges) {
    effect.push(`boxes | ${item.charges.max} | 1.2`, `text | <i>Charges:</i> ${cardText(item, item.charges.recharge)}`);
  }

  const footer = sourceFooter(item.source);
  const card = { count: 1, title, color_front: magicItemColor, contents, tags: ['magic-item', item.rarity] };
  if (layout === 'front-back') {
    card.back_type = 'front';
    card.back = { title: `${title} (cont.)`, color_front: magicItemColor, contents: [...effect, footer] };
  } else {
    contents.push(...effect);
  }
  contents.push(footer);
  return card;
}
