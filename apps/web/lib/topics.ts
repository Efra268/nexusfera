import { TOPICS, type Topic } from '@nexusfera/core/lexicon';
export { TOPICS, type Topic };
// The 14 fields of the sphere sit on the brand arc: cyan, blue, violet, magenta. "General" is neutral.
export const topicColor = (t: string) => {
  const i = (TOPICS as readonly string[]).indexOf(t);
  return i < 1 ? 'var(--mute)' : `hsl(${Math.round(178 + (i - 1) * (154 / 13))} 85% var(--topic-l))`;
};
