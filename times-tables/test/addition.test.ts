import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rightMessage, tryAgainMessage } from '../lib/addition/feedback.ts';
import {
  type AddendCap,
  BIG_MAX_ADDEND,
  BIG_MAX_CHOICE,
  CHOICE_COUNT,
  MAX_ADDEND,
  MAX_CHOICE,
  MIN_ADDEND,
  MIN_CHOICE,
  parseAdditionCard,
  parseAdditionPrompt,
} from '../lib/addition/parse.ts';
import { countLabel, doneCharacters, pairForCard, THINGS } from '../lib/addition/things.ts';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function validChoicesFor(sum: number, maxChoice: number, rand: () => number): [number, number, number, number] {
  const others = shuffled(
    Array.from({ length: maxChoice - MIN_CHOICE + 1 }, (_, i) => i + MIN_CHOICE).filter((n) => n !== sum),
    rand,
  );
  const four = shuffled([sum, others[0], others[1], others[2]], rand);
  return [four[0], four[1], four[2], four[3]];
}

test('parseAdditionCard accepts exact number cards and refuses non-number cards and malformed prompts in both modes', () => {
  assert.deepEqual(parseAdditionCard({ type: 'number', prompt: '3+4 (choices: 5, 7, 8, 10)' }), {
    ok: true,
    problem: { left: 3, right: 4, choices: [5, 7, 8, 10] },
  });
  assert.deepEqual(parseAdditionCard({ type: 'number', prompt: '10+9 (choices: 14, 19, 20, 7)' }, 10), {
    ok: true,
    problem: { left: 10, right: 9, choices: [14, 19, 20, 7] },
  });

  // Non-number cards are refused even with a valid-looking prompt in either mode.
  assert.equal(parseAdditionCard({ type: 'text', prompt: '3+4 (choices: 5, 7, 8, 10)' }).ok, false);
  assert.equal(parseAdditionCard({ type: 'text', prompt: '10+9 (choices: 14, 19, 20, 7)' }, 10).ok, false);

  // Mode 5 (switch off) refuses parts above 5 or choices above 10.
  const invalidForFive = [
    '3+4 (choices: 5, 6, 8, 10)', // sum 7 missing from choices
    '1+2 (choices: 3, 3, 5, 8)', // duplicate choice
    '3+4 (choices: 7, 8)', // fewer than four choices
    '3+4 (choices: 5, 7, 8, 9, 10)', // more than four choices
    '3+4+2 (choices: 7, 9, 8, 10)', // extra addend
    '3.5+4 (choices: 5, 7, 8, 9)', // decimal addend
    '3+4 (choices: -2, 7, 8, 9)', // negative choice
    '3+4 (choices: 7, 8.5, 9, 10)', // decimal choice
    '3+4 (choices: 0, 7, 8, 9)', // choice below 1
    '3+4 (choices: 7, 8, 9, 11)', // choice above 10
    '0+4 (choices: 4, 5, 6, 7)', // addend below 1
    '6+4 (choices: 10, 5, 6, 7)', // addend above 5
    '3+6 (choices: 9, 5, 6, 7)', // second addend above 5
    '03+4 (choices: 5, 7, 8, 10)', // leading zero in addend
    '3+4 (choices: 05, 7, 8, 10)', // leading zero in choice
    'Question 2: 3+4 (choices: 5, 7, 8, 10)', // stray prefix
    '3+4 (choices: 5, 7, 8, 10) please', // stray suffix
    '3 + 4 = | 5, 7, 8, 10', // unanchored / wrong format
    '3 × 4 =', // non-addition
  ];
  for (const prompt of invalidForFive) {
    assert.equal(parseAdditionPrompt(prompt, 5).ok, false, `expected refusal (cap 5) for: ${prompt}`);
  }

  // Mode 10 (switch on) refuses parts above 10, choices above 20, missing sums, duplicates, and noise.
  const invalidForTen = [
    '7+8 (choices: 12, 14, 16, 20)', // sum 15 missing
    '10+10 (choices: 20, 20, 18, 19)', // duplicate choice
    '11+2 (choices: 13, 14, 15, 16)', // addend above 10
    '2+11 (choices: 13, 14, 15, 16)', // second addend above 10
    '0+10 (choices: 10, 11, 12, 13)', // addend below 1
    '8+7 (choices: 0, 15, 16, 17)', // choice below 1
    '10+10 (choices: 18, 19, 20, 21)', // choice above 20
    '08+7 (choices: 12, 15, 16, 19)', // leading zero in addend
    '8+7 (choices: 05, 15, 16, 19)', // leading zero in choice
    '8+7 (choices: 15, 16, 19)', // fewer than four choices
    '8+7 (choices: 12, 15, 16, 19, 20)', // more than four choices
    '8+7+1 (choices: 16, 15, 17, 18)', // extra addend
    'Solve 8+7 (choices: 12, 15, 16, 19)', // stray prefix
  ];
  for (const prompt of invalidForTen) {
    assert.equal(parseAdditionPrompt(prompt, 10).ok, false, `expected refusal (cap 10) for: ${prompt}`);
  }
});

test('property: parseAdditionPrompt accepts iff the prompt matches the anchored grammar with 4 distinct choices in 1..2*cap containing left+right', () => {
  const rand = mulberry32(20261204);
  const modes: readonly { cap: AddendCap; maxChoice: number; trials: number }[] = [
    { cap: MAX_ADDEND, maxChoice: MAX_CHOICE, trials: 6 },
    { cap: BIG_MAX_ADDEND, maxChoice: BIG_MAX_CHOICE, trials: 3 },
  ];

  for (const { cap, maxChoice, trials } of modes) {
    for (let left = MIN_ADDEND; left <= cap; left += 1) {
      for (let right = MIN_ADDEND; right <= cap; right += 1) {
        const sum = left + right;
        for (let trial = 0; trial < trials; trial += 1) {
          const choices = validChoicesFor(sum, maxChoice, rand);
          const prompt = `${left}+${right} (choices: ${choices.join(', ')})`;
          const parsed = parseAdditionPrompt(prompt, cap);
          assert.deepEqual(parsed, { ok: true, problem: { left, right, choices } });
          assert.equal(parsed.problem.choices.length, CHOICE_COUNT);
          assert.ok(parsed.problem.choices.includes(sum));

          // Perturb the valid prompt with every class of noise or broken invariant and verify refusal.
          const wrongOnly = shuffled(
            Array.from({ length: maxChoice }, (_, i) => i + 1).filter((n) => n !== sum),
            rand,
          ).slice(0, 4);
          const duplicateWithSum = [sum, sum, wrongOnly[0], wrongOnly[1]];
          const mutated = [
            `${left}+${right} (choices: ${wrongOnly.join(', ')})`,
            `${left}+${right} (choices: ${duplicateWithSum.join(', ')})`,
            `${left}+${right} (choices: ${choices.slice(0, 3).join(', ')})`,
            `${left}+${right} (choices: ${[...choices, wrongOnly[0]].join(', ')})`,
            ` ${prompt}`,
            `${prompt} `,
            `Solve ${prompt}`,
            `${prompt} (1 point)`,
            `${left}+${right}+1 (choices: ${choices.join(', ')})`,
            `${left}.5+${right} (choices: ${choices.join(', ')})`,
            `${left}+${right} (choices: -${choices[0]}, ${choices[1]}, ${choices[2]}, ${choices[3]})`,
            `${left}+${right} (choices: ${choices.join(' ')})`,
            `${cap + 1}+${right} (choices: ${choices.join(', ')})`,
            `${left}+${right} (choices: ${sum}, ${wrongOnly[0]}, ${wrongOnly[1]}, ${maxChoice + 1})`,
          ];
          for (const bad of mutated) {
            assert.equal(parseAdditionPrompt(bad, cap).ok, false, `expected mutated prompt (cap ${cap}) to be refused: ${bad}`);
          }
        }
      }
    }
  }
});

test('pairForCard and doneCharacters provide varied distinct countable characters', () => {
  const [firstLeft, firstRight] = pairForCard('1-6', 0);
  assert.equal(firstLeft.id, 'cookie');
  assert.equal(firstRight.id, 'unicorn');
  assert.equal(countLabel(firstLeft, 1), '1 cookie');
  assert.equal(countLabel(firstLeft, 3), '3 cookies');
  assert.equal(countLabel(firstRight, 1), '1 unicorn');
  assert.equal(countLabel(firstRight, 4), '4 unicorns');

  const seenThings = new Set<string>();
  for (let i = 0; i < 8; i += 1) {
    const [left, right] = pairForCard(`1-${i * 17 + 3}`, i);
    assert.notEqual(left.id, right.id, `card ${i} pairs two distinct things`);
    seenThings.add(left.id);
    seenThings.add(right.id);
  }
  assert.ok(seenThings.size >= 6, `expected varied fun things across an 8-card deck, saw ${seenThings.size}`);
  assert.ok(THINGS.length >= 8);

  const friends = doneCharacters(8);
  assert.equal(friends.length, 8);
  assert.equal(friends[0].id, 'cookie');
  assert.equal(friends[1].id, 'unicorn');
  assert.equal(new Set(friends.map((f) => f.id)).size, 8);
});

test('feedback messages celebrate right answers and always prompt to try again on wrong answers', () => {
  const right = rightMessage(3, 4, 7, 0);
  assert.match(right, /3\+4 = 7/);

  const prompts = [1, 2, 3, 4, 5].map((attempt) => tryAgainMessage(attempt));
  for (const prompt of prompts) {
    assert.match(prompt, /try again/i);
  }
  assert.notEqual(prompts[0], prompts[1]);
});
