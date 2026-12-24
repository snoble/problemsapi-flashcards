'use client';

import Deck, { AnswerBox, Mark, Moves, Shown, useDeck } from 'flashcards-core/Flashcards';
import { post } from 'flashcards-core/request';
import type { Card, DeckView, Pull } from 'flashcards-core/schemas';
import { z } from 'zod';

import { ANSWER_MAX } from '@/lib/typed';

const Revealed = z.object({ answer: z.string() });

const asTyped = { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false, maxLength: ANSWER_MAX } as const;

// The answer shown on giving up comes from this app's server, which holds the secret key.
export default function Commands({ deck, firstPull }: { deck: DeckView; firstPull: Promise<Pull | null> }) {
  const play = useDeck(deck, firstPull);
  const answerOf = async (pull: Pull, card: Card) =>
    (await post(Revealed, '/api/deck/answer', { deck: deck.slug, key: pull.key, question: card.id })).answer;
  return (
    <Deck play={play}>
      {play.card && (
        <>
          <p className="question words" data-testid="question" data-prompt={play.card.prompt}>
            {play.card.prompt}
          </p>
          <AnswerBox play={play} wide {...asTyped} />
          <Mark play={play} praise={play.praised && `Right! ${play.praised.answer}`}>
            {play.result === 'shown' && <Shown play={play} />}
          </Mark>
          <Moves play={play}>
            <button key="reveal" onClick={() => play.giveUp(answerOf)} disabled={play.busy}>
              Show answer
            </button>
          </Moves>
        </>
      )}
    </Deck>
  );
}
