// The times-tables games: twelve cards each from the times tables up to
// 12 × 12. Each game plays at two paces, five seconds a card to race and
// thirty to learn, and each pace is a deck of its own with its own
// scoreboards. Times tables at five seconds plays on the front page and the
// others at /d/<slug>.
//
// Little addition plays at /addition: eight untimed multiple-choice cards
// for 4-year-olds. By default addends run from 1 to 5 (totals up to 10); a
// switch next to the play button raises addends to 1 to 10 (totals up to 20).
// The Problems API checks single whole-number answers and has no
// multiple-choice type, so each addition stream writes each problem as `a+b`
// with four distinct choices (the right sum and three other whole numbers in
// range), like
//   "3+4 (choices: 5, 7, 8, 10)"
// or
//   "7+8 (choices: 12, 15, 16, 19)"
// and every choice the child taps is sent to POST /learner/check.
import 'server-only';

import { flashcards } from 'flashcards-core/app';
import type { DeckSpec } from 'flashcards-core/schemas';

const games = [
  {
    slug: 'times-tables',
    ref: '1Hg6VkCb9CoPFfx1Uj6rGAgVmxm5WazA',
    title: 'Times tables',
    intro: 'Each deck is 12 cards from the times tables up to 12 × 12. Type your answer and the API checks it.',
  },
  {
    slug: 'missing-factor',
    ref: 'swZ3FknTw4abFVX4eLPzWHPG6YMp9IO0',
    title: 'Missing factor',
    intro: 'Each card is a times-table fact with one factor missing, like 3 × _ = 18. Type the missing number and the API checks it.',
  },
  {
    slug: 'mixed',
    ref: '1yWPfAJbrLn7avcxgoGAb8p7ZQEzP_62',
    title: 'Mixed times tables',
    intro: 'Products and missing factors shuffled together, like 7 × 8 = and 3 × _ = 18. Type the missing number and the API checks it.',
  },
];

// Every deck is twelve cards typed on a number pad, and a right answer
// counts as soon as it is typed.
const deck = { size: 12, mistakeSeconds: 5, acceptTyped: true };

// Each game's two decks: racing keeps the game's slug, learning adds -learning.
const paces = games.map((g) => ({
  racing: { ...g, ...deck, cardSeconds: 5 },
  learning: { ...g, ...deck, slug: `${g.slug}-learning`, title: `${g.title} for learners`, cardSeconds: 30 },
}));

// The shared ref of the `little-addition` stream on problemsapi.com
// (revision 1, program_hash 60349578f1e89398123bd4439cd3722747b7306fd51b6478cf38b7a3303ba39f).
const addition = {
  slug: 'little-addition',
  ref: 'Iu_gVbpGQdluYQQrvyxF0y2N4CcQTjIg',
  title: 'Little addition',
  intro: 'Count the fun pictures and tap the right number! Add numbers from 1 to 5, or flip the switch for parts up to 10.',
  size: 8,
  // The game is untimed and counts no mistakes; a deck must still say both.
  cardSeconds: 120,
  mistakeSeconds: 0,
};

// The shared ref of the `big-addition` stream on problemsapi.com
// (revision 1, program_hash e9d91a7082b675e31e05d694a54fe7cbfbd10d4910cc27e8d58a855e2c6c9b01):
// both addends from 1 to 10, sums up to 20, four distinct choices from 1 to 20.
const additionUpToTen = {
  slug: 'big-addition',
  ref: '2pu-tl-DZsXW8YSwduagZwchQtMKFuD_',
  title: 'Little addition (up to 10)',
  intro: 'Count the fun pictures and tap the right number! Add numbers from 1 to 10, with sums up to 20.',
  size: 8,
  cardSeconds: 120,
  mistakeSeconds: 0,
};

const paths: Record<string, string> = {
  'times-tables': '/',
  [addition.slug]: '/addition',
  [additionUpToTen.slug]: '/addition',
};

export const app = flashcards(
  [...paces.flatMap((p) => [p.racing, p.learning]), addition, additionUpToTen],
  (d) => paths[d.slug] ?? `/d/${encodeURIComponent(d.slug)}`,
);

export const [timesTables] = app.decks;
export const littleAddition = at(addition.slug);
export const bigAddition = at(additionUpToTen.slug);

type Pace = 'racing' | 'learning';
type Paced = { pace: Pace; twin: DeckSpec; others: DeckSpec[] };

function at(slug: string): DeckSpec {
  const found = app.findDeck(slug);
  if (!found) throw new Error(`no deck ${slug}`);
  return found;
}

// Each deck's pace, the same game at the other pace, and the other games at
// its pace, worked out once when the app loads.
const paced = new Map<string, Paced>(
  paces.flatMap((p) =>
    (['racing', 'learning'] as const).map((pace): [string, Paced] => {
      const twin = at(p[pace === 'racing' ? 'learning' : 'racing'].slug);
      const others = paces.filter((o) => o !== p).map((o) => at(o[pace].slug));
      return [p[pace].slug, { pace, twin, others }];
    }),
  ),
);

export function pacing(d: DeckSpec): Paced {
  const found = paced.get(d.slug);
  if (!found) throw new Error(`${d.slug} is not a times-tables deck`);
  return found;
}
