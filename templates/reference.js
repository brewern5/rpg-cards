import { cardText, masteryColor, propertyColor, sourceFooter } from './shared.js';

function referenceCard(record, subtitle, tag, color, icon) {
  return {
    count: 1,
    title: cardText(record, record.name),
    color_front: color,
    icon_back: icon,
    contents: [`subtitle | ${subtitle}`, `text | ${cardText(record, record.text)}`, sourceFooter(record.source)],
    tags: ['reference', tag],
  };
}

export function propertyCard(property) {
  return referenceCard(property, 'Weapon Property', 'weapon-property', propertyColor, 'open-book');
}

export function masteryCard(mastery) {
  return referenceCard(mastery, 'Weapon Mastery', 'weapon-mastery', masteryColor, 'laurels');
}
