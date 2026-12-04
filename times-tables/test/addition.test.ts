import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rightMessage, tryAgainMessage } from '../lib/addition/feedback.ts';
import { CHOICE_COUNT, MAX_ADDEND, MAX_CHOICE, MIN_ADDEND, MIN_CHOICE, parseAdditionCard, parseAdditionPrompt } from '../lib/addition/parse.ts';
import { countLabel, pairForCard, THINGS } from '../lib/addition/things.ts';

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

function validChoicesFor(sum: number, rand: () => number): [number, number, number, number] {
  const others = shuffled(
    Array.from({ length: MAX_CHOICE - MIN_CHOICE + 1 }, (_, i) => i + MIN_CHOICE).filter((n) => n !== sum),
    rand,
  );
  const four = shuffled([sum, others[0], others[1], others[2]], rand);
  return [four[0], four[1], four[2], four[3]];
}

test('parseAdditionCard accepts exact number cards and refuses non-number cards and malformed prompts', () => {
  assert.deepEqual(parseAdditionCard({ type: 'number', prompt: '3+4 (choices: 5, 7, 8, 10)' }), {
    ok: true,
    problem: { left: 3, right: 4, choices: [5, 7, 8, 10] },
  });

  // Non-number cards are refused even with a valid-looking prompt.
  assert.equal(parseAdditionCard({ type: 'text', prompt: '3+4 (choices: 5, 7, 8, 10)' }).ok, false);

  // Every fail-closed case from the contract:
  const invalidPrompts = [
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
  for (const prompt of invalidPrompts) {
    assert.equal(parseAdditionPrompt(prompt).ok, false, `expected refusal for: ${prompt}`);
  }
});

test('property: parseAdditionPrompt accepts iff the prompt matches the anchored grammar with 4 distinct choices in 1..10 containing left+right', () => {
  const rand = mulberry32(20261203);

  // Every valid (left, right) in 1..5 x 1..5 with random distinct choices including the sum is accepted.
  for (let left = MIN_ADDEND; left <= MAX_ADDEND; left += 1) {
    for (let right = MIN_ADDEND; right <= MAX_ADDEND; right += 1) {
      const sum = left + right;
      for (let trial = 0; trial < 8; trial += 1) {
        const choices = validChoicesFor(sum, rand);
        const prompt = `${left}+${right} (choices: ${choices.join(', ')})`;
        const parsed = parseAdditionPrompt(prompt);
        assert.deepEqual(parsed, { ok: true, problem: { left, right, choices } });
        assert.equal(parsed.problem.choices.length, CHOICE_COUNT);
        assert.ok(parsed.problem.choices.includes(sum));

        // Perturb the valid prompt with every class of noise or broken invariant and verify refusal.
        const wrongOnly = shuffled(
          Array.from({ length: MAX_CHOICE }, (_, i) => i + 1).filter((n) => n !== sum),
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
        ];
        for (const bad of mutated) {
          assert.equal(parseAdditionPrompt(bad).ok, false, `expected mutated prompt to be refused: ${bad}`);
        }
      }
    }
  }
});

test('pairForCard starts with cookies and unicorns, always pairs two distinct things, and varies across cards', () => {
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
