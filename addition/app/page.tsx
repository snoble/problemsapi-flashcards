import type { Metadata } from 'next';
import { connection } from 'next/server';

import { DeckPage, deckMetadata } from 'flashcards-core/pages';
import { firstPull } from 'flashcards-core/problemsapi';
import { DeckView } from 'flashcards-core/schemas';

import Addition from '@/app/Addition';
import { littleAddition } from '@/lib/flashcards';

export const metadata: Metadata = deckMetadata(littleAddition);

export default async function Home() {
  // Each visit makes its own first deck.
  await connection();
  return (
    <DeckPage deck={littleAddition}>
      <Addition deck={DeckView.parse(littleAddition)} firstPull={firstPull(littleAddition)} />
    </DeckPage>
  );
}
