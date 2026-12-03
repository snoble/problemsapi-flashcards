// Little addition flashcards for 4-year-olds: 8 untimed multiple-choice
// cards per round, with addends from 1 to 5 and sums up to 10.
//
// Because the Problems API checks single whole-number answers and does not
// have a native multiple-choice type, this deck's stream describes each
// problem as `a+b` together with a list of possible answers in 1..10 (the
// right sum plus distinct wrong choices in 1..10), e.g.:
//   "3+4 (choices: 5, 7, 8, 10)"
// Every choice the child taps is sent to POST /learner/check with the
// publishable key and the pull's token.
import 'server-only';

import { flashcards } from 'flashcards-core/app';

export const STREAM_DESCRIPTION =
  'Addition flashcards for a 4-year-old: two addends each from 1 to 5 so the sum is at most 10. ' +
  'Each question is written like "3+4 (choices: 5, 7, 8, 10)" with four distinct whole-number choices from 1 to 10, ' +
  'one of which is the right sum and three are wrong numbers in 1 to 10. The answer is the whole-number sum.';

// Shared ref of the `little-addition` stream on problemsapi.com
// (revision 1, program_hash 60349578f1e89398123bd4439cd3722747b7306fd51b6478cf38b7a3303ba39f).
export const ADDITION_STREAM_REF = 'Iu_gVbpGQdluYQQrvyxF0y2N4CcQTjIg';

export const app = flashcards(
  [
    {
      slug: 'little-addition',
      ref: ADDITION_STREAM_REF,
      title: 'Little addition',
      intro: 'Count the fun pictures and tap the right number! Add numbers from 1 to 5, with sums up to 10.',
      size: 8,
      // Unused by the untimed kid-friendly deck UI; kept to satisfy DeckSpec.
      cardSeconds: 120,
      mistakeSeconds: 0,
    },
  ],
  () => '/',
);

export const [littleAddition] = app.decks;
