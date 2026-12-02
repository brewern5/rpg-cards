import { cardText, classFeatureColor, sourceFooter } from './shared.js';

export function classFeatureCard(feature) {
  const className = cardText(feature, feature.class);
  const subclass = feature.subclass === undefined ? '' : ` (${cardText(feature, feature.subclass)})`;
  const icon = feature.subclass === undefined ? 'crossed-swords' : 'laurels';
  return {
    count: 1,
    title: cardText(feature, feature.name),
    color_front: classFeatureColor,
    icon_front: icon,
    icon_back: icon,
    contents: [
      `subtitle | Level ${feature.level} ${className}${subclass}`,
      ...cardText(feature, feature.text).split('\n\n').map(paragraph => `text | ${paragraph}`),
      sourceFooter(feature.source),
    ],
    tags: ['class-feature', className, ...(feature.subclass === undefined ? [] : [feature.subclass])],
  };
}
