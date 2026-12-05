// Fun countable things shown in two distinct groups on every addition card.
// Kept varied and deterministic per card so left and right are always two
// different things (e.g. cookies + unicorns) and consecutive cards stay fresh.

export type ThingId =
  | 'cookie'
  | 'unicorn'
  | 'star'
  | 'dinosaur'
  | 'strawberry'
  | 'cupcake'
  | 'rocket'
  | 'butterfly'
  | 'balloon'
  | 'duckling';

export type Thing = {
  id: ThingId;
  singular: string;
  plural: string;
};

export const THINGS: readonly Thing[] = [
  { id: 'cookie', singular: 'cookie', plural: 'cookies' },
  { id: 'unicorn', singular: 'unicorn', plural: 'unicorns' },
  { id: 'dinosaur', singular: 'dinosaur', plural: 'dinosaurs' },
  { id: 'star', singular: 'star', plural: 'stars' },
  { id: 'strawberry', singular: 'strawberry', plural: 'strawberries' },
  { id: 'rocket', singular: 'rocket', plural: 'rockets' },
  { id: 'cupcake', singular: 'cupcake', plural: 'cupcakes' },
  { id: 'butterfly', singular: 'butterfly', plural: 'butterflies' },
  { id: 'balloon', singular: 'balloon', plural: 'balloons' },
  { id: 'duckling', singular: 'duckling', plural: 'ducklings' },
];

export function countLabel(thing: Thing, count: number): string {
  return `${count} ${count === 1 ? thing.singular : thing.plural}`;
}

function hashText(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0;
  }
  return h;
}

// Card 0 always pairs cookies and unicorns so the opening card greets a
// 4-year-old with two favorites; every card after pairs two distinct things
// using its card index and id so consecutive cards feel varied.
export function pairForCard(cardId: string, cardIndex: number): [Thing, Thing] {
  const n = THINGS.length;
  if (cardIndex === 0) {
    return [THINGS[0], THINGS[1]];
  }
  const seed = hashText(cardId);
  const leftIndex = (cardIndex * 2 + (seed % 3)) % n;
  const offset = 1 + ((cardIndex + Math.floor(seed / 3)) % (n - 1));
  const rightIndex = (leftIndex + offset) % n;
  return [THINGS[leftIndex], THINGS[rightIndex]];
}

// Dancing celebration characters shown at the end of a round so the child can
// tap and count one character for every puzzle solved.
export function doneCharacters(count: number): Thing[] {
  return Array.from({ length: count }, (_, i) => THINGS[i % THINGS.length]);
}
