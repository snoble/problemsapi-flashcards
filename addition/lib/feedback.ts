// Warm, encouraging messages for a 4-year-old. Every wrong answer gives a
// gentle try-again prompt and never shames or ends the turn.

const RIGHT_CHEERS = ['Yay!', 'Hooray!', 'Awesome!', 'Woohoo!', 'Super!', 'You did it!'] as const;

const TRY_AGAIN_PROMPTS = [
  "Almost! Let's count the pictures together and try again!",
  'Oopsie! Tap each picture to count and try again!',
  'Good try! Count both groups and try again!',
  'So close! Count them all up and try again!',
] as const;

export function rightMessage(left: number, right: number, sum: number, cardIndex: number): string {
  const cheer = RIGHT_CHEERS[Math.abs(cardIndex) % RIGHT_CHEERS.length];
  return `${cheer} ${left}+${right} = ${sum}`;
}

export function tryAgainMessage(wrongCount: number): string {
  const index = Math.max(0, wrongCount - 1) % TRY_AGAIN_PROMPTS.length;
  return TRY_AGAIN_PROMPTS[index];
}
