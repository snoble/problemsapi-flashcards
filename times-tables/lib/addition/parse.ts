// Fail-closed parser for multiple-choice addition cards from the Problems API.
// The API checks a single whole-number answer and has no native multiple-choice
// question type, so the `little-addition` stream emits number cards whose prompt
// matches the exact grammar:
//   "<a>+<b> (choices: <c1>, <c2>, <c3>, <c4>)"
// where a, b are whole numbers in 1..5, c1..c4 are four distinct whole numbers
// in 1..10, and one of c1..c4 is the exact sum a + b.

export const MIN_ADDEND = 1;
export const MAX_ADDEND = 5;
export const MIN_CHOICE = 1;
export const MAX_CHOICE = 10;
export const CHOICE_COUNT = 4;

export type AdditionProblem = {
  left: number;
  right: number;
  choices: [number, number, number, number];
};

export type ParseResult =
  | { ok: true; problem: AdditionProblem }
  | { ok: false; reason: string };

const PROMPT_GRAMMAR = /^([1-5])\+([1-5]) \(choices: (10|[1-9]), (10|[1-9]), (10|[1-9]), (10|[1-9])\)$/;

export function parseAdditionPrompt(prompt: string): ParseResult {
  const match = PROMPT_GRAMMAR.exec(prompt);
  if (!match) {
    return { ok: false, reason: `Prompt does not match "a+b (choices: c1, c2, c3, c4)": "${prompt}"` };
  }

  const left = Number(match[1]);
  const right = Number(match[2]);
  const choices: [number, number, number, number] = [
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
  ];

  if (new Set(choices).size !== CHOICE_COUNT) {
    return { ok: false, reason: `Choices must be four distinct numbers in 1..10: "${prompt}"` };
  }

  const sum = left + right;
  if (!choices.includes(sum)) {
    return { ok: false, reason: `Choices must include the sum ${sum}: "${prompt}"` };
  }

  return { ok: true, problem: { left, right, choices } };
}

export function parseAdditionCard(card: { type: string; prompt: string }): ParseResult {
  if (card.type !== 'number') {
    return { ok: false, reason: `Expected a number card, got "${card.type}"` };
  }
  return parseAdditionPrompt(card.prompt);
}
