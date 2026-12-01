import { cardText, sourceFooter, spellColor } from './shared.js';

function continuationIndex(paragraphs) {
  // The front has less room because it also carries the spell's casting details.
  const target = paragraphs.join('').length * 0.4;
  let length = 0;
  let index = 0;
  let distance = target;
  for (const [paragraphIndex, paragraph] of paragraphs.slice(0, -1).entries()) {
    length += paragraph.length;
    const nextDistance = Math.abs(length - target);
    if (nextDistance >= distance) break;
    distance = nextDistance;
    index = paragraphIndex + 1;
  }
  return index;
}

export function spellCard(spell, _data, _display, layout = 'front') {
  const title = cardText(spell, spell.name);
  const school = spell.school[0].toUpperCase() + spell.school.slice(1);
  const subtitle = spell.level === 0 ? `${school} Cantrip` : `Level ${spell.level} ${school}`;
  const contents = [
    `subtitle | ${subtitle}`,
    `property | Casting Time | ${cardText(spell, spell.castingTime)}`,
    `property | Range | ${cardText(spell, spell.range)}`,
    `property | Components | ${cardText(spell, spell.components)}`,
    `property | Duration | ${cardText(spell, spell.duration)}`,
  ];
  const paragraphs = spell.effect.map(text => `text | ${cardText(spell, text)}`);
  const footer = sourceFooter(spell.source);
  const card = {
    count: 1,
    title,
    color_front: spellColor,
    icon_front: 'magic-swirl',
    icon_back: 'magic-swirl',
    contents,
    tags: ['spell', spell.school],
  };
  if (layout === 'front-back') {
    const split = continuationIndex(spell.effect);
    contents.push(...paragraphs.slice(0, split), 'text | <i>Effect continues on the back.</i>');
    card.back_type = 'front';
    card.back = { title: `${title} (cont.)`, color_front: spellColor, contents: [...paragraphs.slice(split), footer] };
  } else {
    contents.push(...paragraphs);
  }
  contents.push(footer);
  return card;
}
