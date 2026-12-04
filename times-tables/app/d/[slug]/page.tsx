import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';

import { deckMetadata } from 'flashcards-core/pages';

import TablesPage from '@/app/TablesPage';
import { app } from '@/lib/flashcards';

export async function generateMetadata({ params }: PageProps<'/d/[slug]'>): Promise<Metadata> {
  const deck = app.findDeck((await params).slug);
  return deck ? deckMetadata(deck) : {};
}

// A deck that plays at a path of its own (times tables on the front page,
// little addition at /addition) is not played here: its link leads there.
export default async function DeckRoute({ params }: PageProps<'/d/[slug]'>) {
  const deck = app.findDeck((await params).slug);
  if (!deck) notFound();
  if (app.path(deck) !== `/d/${encodeURIComponent(deck.slug)}`) redirect(app.path(deck));
  // Each visit makes its own first deck.
  await connection();
  return <TablesPage deck={deck} />;
}
