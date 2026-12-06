import type { Metadata } from 'next';
import { connection } from 'next/server';

import { DeckPage, deckMetadata } from 'flashcards-core/pages';
import { firstPull, learnerAccess } from 'flashcards-core/problemsapi';
import { DeckView } from 'flashcards-core/schemas';

import Addition from '@/app/addition/Addition';
import { bigAddition, littleAddition } from '@/lib/flashcards';
// Only this page's markup uses these styles, so they load with it.
import '@/app/addition/addition.css';

export const metadata: Metadata = deckMetadata(littleAddition);

function tryLearnerAccess() {
  try {
    return learnerAccess();
  } catch {
    return null;
  }
}

// /addition: little addition, a game of its own beside the times tables.
export default async function AdditionPage() {
  // Each visit makes its own first deck.
  await connection();
  return (
    <DeckPage deck={littleAddition}>
      <Addition
        deck={DeckView.parse(littleAddition)}
        bigDeck={DeckView.parse(bigAddition)}
        firstPull={firstPull(littleAddition)}
        access={tryLearnerAccess()}
      />
    </DeckPage>
  );
}
