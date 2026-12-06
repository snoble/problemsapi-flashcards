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
import {
  COUNTABLE_ICON_PACK_TYPE,
  countLabel,
  doneCharacters,
  formatPackName,
  GrantedIconPack,
  pairForCard,
  parseCustomIconPack,
  pixelIndex,
  THINGS,
  welcomePair,
} from '../lib/addition/things.ts';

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
    { cap: MAX_ADDEND, maxChoice: MAX_CHOICE, trials: 8 },
    { cap: BIG_MAX_ADDEND, maxChoice: BIG_MAX_CHOICE, trials: 4 },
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

function makeGrid(fill = '0', rows = 16, cols = 16): string[] {
  const edge = '.'.repeat(cols);
  const mid = cols >= 4 ? `..${fill.repeat(cols - 4)}..` : fill.repeat(cols);
  return Array.from({ length: rows }, (_, y) => (y < 2 || y >= rows - 2 ? edge : mid));
}

function validCustomPackPayload() {
  return {
    items: [
      { singular: 'rocket', plural: 'rockets', palette: ['#E15B3E', '#F4C95D', '#2D3A4B', '#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888', '#999999'], grid: makeGrid('b') },
      { singular: 'planet', plural: 'planets', palette: ['#4A90D9', '#8EC5FC', '#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888', '#AAAAAA'], grid: makeGrid('A') },
      { singular: 'robot', plural: 'robots', palette: ['#6C7A89', '#45D09E'], grid: makeGrid('0') },
      { singular: 'star', plural: 'stars', palette: ['#F5B700', '#FFF1A8'], grid: makeGrid('1') },
      { singular: 'comet', plural: 'comets', palette: ['#7F5AF0', '#2CB67D'], grid: makeGrid('0') },
      { singular: 'alien', plural: 'aliens', palette: ['#38B000', '#1B4332'], grid: makeGrid('1') },
    ],
  };
}

test('parseCustomIconPack validates builtin:countable-icon-pack@1 payloads and pairs custom countable things', () => {
  assert.equal(pixelIndex('0'), 0);
  assert.equal(pixelIndex('9'), 9);
  assert.equal(pixelIndex('a'), 10);
  assert.equal(pixelIndex('B'), 11);
  assert.equal(pixelIndex('z'), -1);

  const valid = parseCustomIconPack(validCustomPackPayload());
  assert.ok(valid.ok);
  assert.equal(valid.things.length, 6);
  assert.equal(valid.things[0].art.kind, 'pixel');

  const [wLeft, wRight] = welcomePair(valid.things);
  assert.equal(wLeft.singular, 'rocket');
  assert.equal(wRight.singular, 'planet');
  const [defaultLeft, defaultRight] = welcomePair([valid.things[0]]);
  assert.equal(defaultLeft.id, 'cookie');
  assert.equal(defaultRight.id, 'unicorn');

  const [c0Left, c0Right] = pairForCard('1-0', 0, valid.things);
  assert.equal(c0Left.singular, 'rocket');
  assert.equal(c0Right.singular, 'planet');
  for (let i = 1; i < 8; i += 1) {
    const [left, right] = pairForCard(`custom-${i}`, i, valid.things);
    assert.notEqual(left.id, right.id);
    assert.equal(left.art.kind, 'pixel');
    assert.equal(right.art.kind, 'pixel');
  }

  const customDone = doneCharacters(8, valid.things);
  assert.equal(customDone.length, 8);
  assert.equal(customDone[0].singular, 'rocket');
  assert.equal(customDone[6].singular, 'rocket');

  // GrantedIconPack accepts exact type_ref + resource name and rejects mismatched type_ref.
  assert.equal(formatPackName('space-icons'), 'space icons');
  assert.equal(formatPackName('ocean_friends'), 'ocean friends');
  assert.equal(formatPackName('---'), 'custom pictures');
  assert.equal(
    GrantedIconPack.safeParse({
      token: 'tok',
      resource: 'space-icons',
      type_ref: COUNTABLE_ICON_PACK_TYPE,
      schema_hash: 's1-0123456789abcdef',
      payload: validCustomPackPayload(),
    }).success,
    true,
  );
  assert.equal(
    GrantedIconPack.safeParse({
      token: 'tok',
      resource: 'space-icons',
      type_ref: 'user:other/type@1',
      schema_hash: 's1-0123456789abcdef',
      payload: {},
    }).success,
    false,
  );

  // Code-point name length matches Bosatsu's length_String (24 emoji = 24 code points / 48 UTF-16 units).
  const emojiOk = validCustomPackPayload();
  emojiOk.items[0].singular = '🚀'.repeat(24);
  emojiOk.items[0].plural = '🚀'.repeat(28);
  assert.equal(parseCustomIconPack(emojiOk).ok, true);
  const emojiTooLong = validCustomPackPayload();
  emojiTooLong.items[0].singular = '🚀'.repeat(25);
  assert.equal(parseCustomIconPack(emojiTooLong).ok, false);

  // Reject malformed packs: too few items, blank name, bad color, bad grid size, out-of-range pixel, sparse icon.
  assert.equal(parseCustomIconPack({ items: validCustomPackPayload().items.slice(0, 5) }).ok, false);
  const blankName = validCustomPackPayload();
  blankName.items[0].singular = '   ';
  assert.equal(parseCustomIconPack(blankName).ok, false);
  const unicodeServerBlank = validCustomPackPayload();
  unicodeServerBlank.items[0].plural = '\u00a0\u2007\u2009\u202f\u3000';
  assert.equal(parseCustomIconPack(unicodeServerBlank).ok, false);
  // U+2003 (em space) is not in MathStreams/ResourceTypes::is_space, so client matches server parity.
  const emSpaceName = validCustomPackPayload();
  emSpaceName.items[0].singular = '\u2003';
  assert.equal(parseCustomIconPack(emSpaceName).ok, true);
  const badColor = validCustomPackPayload();
  badColor.items[0].palette[0] = 'red';
  assert.equal(parseCustomIconPack(badColor).ok, false);
  const badGrid = validCustomPackPayload();
  badGrid.items[0].grid = makeGrid('0', 15, 16);
  assert.equal(parseCustomIconPack(badGrid).ok, false);
  const outOfRange = validCustomPackPayload();
  outOfRange.items[2].grid = makeGrid('5');
  assert.equal(parseCustomIconPack(outOfRange).ok, false);
  const sparse = validCustomPackPayload();
  sparse.items[2].grid = [
    '0...............',
    ...Array.from({ length: 15 }, () => '................'),
  ];
  assert.equal(parseCustomIconPack(sparse).ok, false);
});
