// Fun countable things shown in two distinct groups on every addition card.
// Built-in items render hand-crafted SVGs; custom packs loaded from a
// Problems API grant (`builtin:countable-icon-pack@1`) render 16x16 indexed
// pixel bitmaps validated strictly before use.
import { z } from 'zod';

export const COUNTABLE_ICON_PACK_TYPE = 'builtin:countable-icon-pack@1';
export const ICON_GRID_SIZE = 16;
export const MIN_PACK_ITEMS = 6;
export const MAX_PACK_ITEMS = 12;
export const MIN_PALETTE_COLORS = 2;
export const MAX_PALETTE_COLORS = 12;
export const MIN_COLORED_PIXELS = 16;

export type BuiltinThingId =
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

export type ThingArtSpec =
  | { kind: 'builtin'; id: BuiltinThingId }
  | { kind: 'pixel'; palette: readonly string[]; grid: readonly string[] };

export type Thing = {
  id: string;
  singular: string;
  plural: string;
  art: ThingArtSpec;
};

export const THINGS: readonly Thing[] = [
  { id: 'cookie', singular: 'cookie', plural: 'cookies', art: { kind: 'builtin', id: 'cookie' } },
  { id: 'unicorn', singular: 'unicorn', plural: 'unicorns', art: { kind: 'builtin', id: 'unicorn' } },
  { id: 'dinosaur', singular: 'dinosaur', plural: 'dinosaurs', art: { kind: 'builtin', id: 'dinosaur' } },
  { id: 'star', singular: 'star', plural: 'stars', art: { kind: 'builtin', id: 'star' } },
  { id: 'strawberry', singular: 'strawberry', plural: 'strawberries', art: { kind: 'builtin', id: 'strawberry' } },
  { id: 'rocket', singular: 'rocket', plural: 'rockets', art: { kind: 'builtin', id: 'rocket' } },
  { id: 'cupcake', singular: 'cupcake', plural: 'cupcakes', art: { kind: 'builtin', id: 'cupcake' } },
  { id: 'butterfly', singular: 'butterfly', plural: 'butterflies', art: { kind: 'builtin', id: 'butterfly' } },
  { id: 'balloon', singular: 'balloon', plural: 'balloons', art: { kind: 'builtin', id: 'balloon' } },
  { id: 'duckling', singular: 'duckling', plural: 'ducklings', art: { kind: 'builtin', id: 'duckling' } },
];

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

export function pixelIndex(ch: string): number {
  const code = ch.charCodeAt(0);
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 97 && code <= 102) return code - 87;
  if (code >= 65 && code <= 70) return code - 55;
  return -1;
}

const codePointLength = (text: string): number => Array.from(text).length;

// Matches MathStreams/ResourceTypes::is_space (and MathStreams/Answers::is_space)
// so client-side validation agrees exactly with server-side validation.
const SERVER_SPACE_CHARS = new Set([
  ' ',
  '\t',
  '\n',
  '\r',
  '\u00a0',
  '\u2007',
  '\u2009',
  '\u202f',
  '\u3000',
]);

const hasNonSpace = (text: string): boolean =>
  Array.from(text).some((ch) => !SERVER_SPACE_CHARS.has(ch));

const RawIconItem = z.object({
  singular: z.string().refine((s) => {
    const len = codePointLength(s);
    return len >= 1 && len <= 24 && hasNonSpace(s);
  }),
  plural: z.string().refine((s) => {
    const len = codePointLength(s);
    return len >= 1 && len <= 28 && hasNonSpace(s);
  }),
  palette: z.array(z.string().regex(HEX_COLOR)).min(MIN_PALETTE_COLORS).max(MAX_PALETTE_COLORS),
  grid: z.array(z.string().length(ICON_GRID_SIZE)).length(ICON_GRID_SIZE),
});

const RawIconPack = z.object({
  items: z.array(RawIconItem).min(MIN_PACK_ITEMS).max(MAX_PACK_ITEMS),
});

export const GrantedIconPack = z.object({
  token: z.string().min(1),
  resource: z.string().min(1),
  type_ref: z.literal(COUNTABLE_ICON_PACK_TYPE),
  schema_hash: z.string().min(1),
  payload: z.unknown(),
});
export type GrantedIconPack = z.infer<typeof GrantedIconPack>;

export function formatPackName(slug: string): string {
  const cleaned = slug.replace(/[-_]+/g, ' ').trim();
  return cleaned || 'custom pictures';
}

export type ParseIconPackResult =
  | { ok: true; things: readonly Thing[] }
  | { ok: false; reason: string };

export function parseCustomIconPack(raw: unknown): ParseIconPackResult {
  const parsed = RawIconPack.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, reason: 'Icon pack does not match builtin:countable-icon-pack@1.' };
  }
  const things: Thing[] = [];
  for (let i = 0; i < parsed.data.items.length; i += 1) {
    const item = parsed.data.items[i];
    let colored = 0;
    for (const row of item.grid) {
      for (let x = 0; x < row.length; x += 1) {
        const ch = row[x];
        if (ch === '.') continue;
        const idx = pixelIndex(ch);
        if (idx < 0 || idx >= item.palette.length) {
          return { ok: false, reason: `Icon ${i} contains out-of-range pixel '${ch}'.` };
        }
        colored += 1;
      }
    }
    if (colored < MIN_COLORED_PIXELS) {
      return { ok: false, reason: `Icon ${i} has fewer than ${MIN_COLORED_PIXELS} colored pixels.` };
    }
    things.push({
      id: `custom-${i}`,
      singular: item.singular,
      plural: item.plural,
      art: { kind: 'pixel', palette: item.palette, grid: item.grid },
    });
  }
  return { ok: true, things };
}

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

function activePool(pool?: readonly Thing[]): readonly Thing[] {
  return pool && pool.length >= 2 ? pool : THINGS;
}

export function welcomePair(pool?: readonly Thing[]): [Thing, Thing] {
  const items = activePool(pool);
  return [items[0], items[1]];
}

// Card 0 always pairs the first two items (cookies + unicorns by default) so
// the opening card greets a 4-year-old with two favorites; every card after
// pairs two distinct things using its card index and id so consecutive cards
// feel varied.
export function pairForCard(cardId: string, cardIndex: number, pool?: readonly Thing[]): [Thing, Thing] {
  const items = activePool(pool);
  const n = items.length;
  if (cardIndex === 0) {
    return [items[0], items[1]];
  }
  const seed = hashText(cardId);
  const leftIndex = (cardIndex * 2 + (seed % 3)) % n;
  const offset = 1 + ((cardIndex + Math.floor(seed / 3)) % (n - 1));
  const rightIndex = (leftIndex + offset) % n;
  return [items[leftIndex], items[rightIndex]];
}

// Dancing celebration characters shown at the end of a round so the child can
// tap and count one character for every puzzle solved.
export function doneCharacters(count: number, pool?: readonly Thing[]): Thing[] {
  const items = activePool(pool);
  return Array.from({ length: count }, (_, i) => items[i % items.length]);
}
