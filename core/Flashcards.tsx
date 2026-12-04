'use client';

// The deck in the browser, shared by every flashcards app: it reads a pull,
// shows its cards one at a time against the clock, sends each answer to be
// marked, brings missed cards back, times the deck and offers the boards.
// The app draws each card's face: its question, how an answer is given, the
// mark and the moves (see useDeck, Deck, Mark, AnswerBox and Moves).
// A right answer puts up the next card at once, with nothing to press. The
// answer box is never disabled, never replaced and keeps the focus from card
// to card, so a phone keeps its keyboard up for the whole deck.
import { type FormEvent, type InputHTMLAttributes, type MouseEvent, type ReactNode, type RefObject, useRef, useState } from 'react';

import Boards, { type Finish } from './Boards';
import { post } from './request';
import { type Card, type DeckView, type Fingerprints, LearnerChecked, LearnerPull, Pull, seconds, secondsWord } from './schemas';

type Loaded = { pull: Pull; cards: Card[] };
// What a card on show can say of its last answer. A right answer is not
// one of them: its card has already left (see Praised).
// `shown`: the learner gave up and was shown the answer.
export type Result = 'wrong' | 'unread' | 'shown' | null;
// The card just answered right and the answer as it was sent, said under
// the card that took its place until the learner types again.
export type Praised = { card: Card; answer: string };
type Stage =
  | { name: 'idle' }
  | { name: 'loading' }
  // `showing` keys the timer bar, so a card that comes back restarts it.
  | { name: 'card'; at: number; showing: number; tries: number; result: Result }
  | { name: 'done' };

// A deck in play: what the app's card face reads, and the moves it makes.
export type Play = {
  deck: DeckView;
  stage: Stage['name'];
  // The card on show, while a card is.
  card: Card | null;
  result: Result;
  praised: Praised | null;
  // The answer shown to a learner who gave up.
  shown: string;
  answer: string;
  input: RefObject<HTMLInputElement | null>;
  busy: boolean;
  notice: string;
  // The learner was shown the answer: the card waits for Next card.
  settled: boolean;
  type: (typed: string) => void;
  check: (event: FormEvent) => void;
  next: () => void;
  skip: () => void;
  // Shows the card's answer, fetched by `answerOf`; it counts as a mistake
  // and the card comes back later.
  giveUp: (answerOf: (pull: Pull, card: Card) => Promise<string>) => void;
  // For the panels around the card.
  view: {
    cards: number;
    // Which card is up, and how many missed cards wait at the back.
    progress: string;
    showing: number;
    problem: string;
    firstTry: number;
    cameBack: number;
    finish: Finish | null;
    start: () => void;
  };
};

// After this many right answers, the next deck starts loading.
const PREFETCH_AT = 5;

async function cardsFor(pull: Pull): Promise<Loaded> {
  const { questions } = await post(LearnerPull, `${pull.apiUrl}/learner/pull`, { token: pull.token }, pull.publishableKey);
  if (questions.length === 0) throw new Error('The deck came back empty. Try another.');
  return { pull, cards: questions };
}

// The typed answer as it is checked and sent: a whole number is read as
// one, so 06 is 6.
function normal(card: Card, typed: string): string {
  const given = typed.trim();
  return card.type === 'number' && /^\d+$/.test(given) ? String(Number(given)) : given;
}

// The typed answer, as sent, if it is the card's by its fingerprint.
async function matches(prints: Fingerprints, card: Card, typed: string): Promise<string | null> {
  const want = prints.byQuestion[card.id];
  const given = normal(card, typed);
  if (!want || !given) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${prints.salt}:${given}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('') === want ? given : null;
}

// The mark under a card: a wrong answer and a notice read the same in every
// deck. `praise` is what the app says of the card just answered right
// (play.praised), in place of "Right!".
export function Mark({ play, praise, children }: { play: Play; praise?: ReactNode; children?: ReactNode }) {
  const { result, notice, praised } = play;
  const right = result === null && praised !== null;
  return (
    <p className={`mark ${right ? 'right' : result || notice ? 'wrong' : ''}`} role="status">
      {result === 'wrong' ? 'Not quite. Try again.' : right ? (praise ?? 'Right!') : result === null ? notice : children}
    </p>
  );
}

// The answer shown to a learner who gave up: on a line of its own, set as
// it is typed, apart from the sentence about the card coming back, so an
// answer that ends in punctuation (`git add .`) does not run into it.
export function Shown({ play }: { play: Play }) {
  return (
    <>
      <code className="shown" data-testid="answer">
        {play.shown}
      </code>
      <span className="shown-note">It comes back later, and counts as a mistake.</span>
    </>
  );
}

// Pressing a button beside the answer box does not take the focus from it,
// so a phone's keyboard stays up through a tap on Check or Skip.
const keepFocus = (event: MouseEvent) => event.preventDefault();

// A typed answer and its Check button. A `wide` box fills the card's width,
// for answers longer than a number, such as a command.
export function AnswerBox({ play, wide, ...typing }: { play: Play; wide?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const { input, answer, type, check, settled, busy } = play;
  return (
    <form className={wide ? 'answer wide' : 'answer'} onSubmit={check}>
      <input
        ref={input}
        value={answer}
        onChange={(e) => type(e.target.value)}
        autoFocus
        {...typing}
        enterKeyHint={settled ? 'next' : 'go'}
        autoComplete="off"
        aria-label="Your answer"
      />
      {!settled && (
        <button className="primary" type="submit" disabled={busy} onMouseDown={keepFocus}>
          Check
        </button>
      )}
    </form>
  );
}

// Next card once the learner has been shown the answer; until then Skip and
// the app's own moves.
export function Moves({ play, children }: { play: Play; children?: ReactNode }) {
  return (
    <div className="row">
      {play.settled ? (
        <button key="next" onClick={play.next}>
          Next card
        </button>
      ) : (
        <>
          <button key="skip" onClick={play.skip} disabled={play.busy} onMouseDown={keepFocus}>
            Skip
          </button>
          {children}
        </>
      )}
    </div>
  );
}

export function useDeck(deck: DeckView, firstPull: Promise<Pull | null>): Play {
  const cardMs = deck.cardSeconds * 1000;
  const newDeck = async () => cardsFor(await post(Pull, '/api/deck', { deck: deck.slug }));
  const [pull, setPull] = useState<Pull | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [queue, setQueue] = useState<number[]>([]);
  const [stage, setStage] = useState<Stage>({ name: 'idle' });
  const [answer, setAnswer] = useState('');
  const [revealed, setRevealed] = useState('');
  const [praised, setPraised] = useState<Praised | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [firstTry, setFirstTry] = useState(0);
  // Read when the last card is answered, in the same turn as its last
  // mistake may have been counted.
  const mistakes = useRef(0);
  const [finish, setFinish] = useState<Finish | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const upcoming = useRef<Promise<Loaded> | null>(null);
  const usedFirst = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const showings = useRef(0);
  const startedAt = useRef(0);
  const decks = useRef(0);
  // Cards that timed out, were skipped or given up on: a later right answer
  // is not first-try, and each one came back for another go.
  const [missed, setMissed] = useState<ReadonlySet<number>>(new Set());
  // A check on its way, and whether its card's time ran out meanwhile.
  const inFlight = useRef(false);
  const late = useRef(false);
  const lastSent = useRef('');
  const expire = useRef(() => {});
  // The answer box as last typed, the showing of the last card answered
  // right, and how many checks have come back.
  const typedNow = useRef('');
  const rightAt = useRef(0);
  const checked = useRef(0);
  const settled = stage.name === 'card' && stage.result === 'shown';

  function show(at: number) {
    showings.current += 1;
    late.current = false;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => expire.current(), cardMs);
    setAnswer('');
    typedNow.current = '';
    setStage({ name: 'card', at, showing: showings.current, tries: 0, result: null });
    input.current?.focus();
  }

  async function nextDeck(): Promise<Loaded> {
    const ready = upcoming.current;
    upcoming.current = null;
    if (ready) return ready.catch(newDeck);
    if (usedFirst.current) return newDeck();
    usedFirst.current = true;
    const made = await firstPull;
    return made ? cardsFor(made) : newDeck();
  }

  async function start() {
    setProblem('');
    setNotice('');
    setBusy(true);
    setStage({ name: 'loading' });
    try {
      const loaded = await nextDeck();
      window.scrollTo(0, 0);
      setPull(loaded.pull);
      setCards(loaded.cards);
      setQueue(loaded.cards.map((_, i) => i));
      setMissed(new Set());
      setFirstTry(0);
      mistakes.current = 0;
      setPraised(null);
      setFinish(null);
      decks.current += 1;
      startedAt.current = performance.now();
      show(0);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
      setStage({ name: 'idle' });
    } finally {
      setBusy(false);
    }
  }

  function later(at: number, timedOut: boolean) {
    setMissed((m) => new Set(m).add(at));
    setPraised(null);
    const rest = [...queue.slice(1), at];
    setQueue(rest);
    setNotice(timedOut ? "Time's up. That card comes back later." : '');
    show(rest[0]);
  }

  // A right answer puts up the next card at once. At the deadline, or when
  // time ran out while the check was on its way, anything but a right answer
  // is a timeout, not a mistake.
  async function mark(given: string, atDeadline: boolean) {
    if (stage.name !== 'card' || !pull) return;
    const card = cards[stage.at];
    setProblem('');
    inFlight.current = true;
    setBusy(true);
    let result: Result | 'right' = null;
    let tries = stage.tries;
    let sent = given;
    try {
      // A right answer typed while a wrong one was on its way is checked next.
      for (;;) {
        const { marks } = await post(
          LearnerChecked,
          `${pull.apiUrl}/learner/check`,
          { token: pull.token, by_question: [{ question: card.id, answer: sent }] },
          pull.publishableKey,
        );
        const found = marks.find((m) => m.question === card.id);
        if (!found) throw new Error('The check came back without a mark for this card.');
        result = found.correct ? 'right' : found.type === 'number' && found.value == null ? 'unread' : 'wrong';
        tries += 1;
        checked.current += 1;
        const retyped = result === 'right' || !pull.fingerprints ? null : await matches(pull.fingerprints, card, typedNow.current);
        if (!retyped || retyped === sent) break;
        if (result === 'wrong' && !atDeadline && !late.current) mistakes.current += 1;
        sent = retyped;
        lastSent.current = sent;
      }
      input.current?.focus();
      if (result === 'right') {
        rightAt.current = stage.showing;
        clearTimeout(timer.current);
        if (tries === 1 && !missed.has(stage.at)) setFirstTry((n) => n + 1);
        // Enter and the deadline send the box as typed, so the praise reads
        // the answer as the number it was marked as (016 as 16).
        setPraised({ card, answer: normal(card, sent) });
        // This runs after the check came back, with the queue and stage of
        // the turn that sent it. They still hold: nothing else moves the
        // deck while a check is out (Skip, Show answer, Enter and the
        // deadline all wait on inFlight).
        advance();
      } else {
        if (result === 'wrong' && !atDeadline && !late.current) mistakes.current += 1;
        input.current?.select();
        setStage({ ...stage, tries, result });
      }
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
    if (result !== 'right' && (atDeadline || late.current)) later(stage.at, true);
  }

  // Giving up shows the card's answer, counts as a mistake, and sends the
  // card to the back of the deck when the learner moves on.
  async function giveUp(answerOf: (pull: Pull, card: Card) => Promise<string>) {
    if (stage.name !== 'card' || !pull || inFlight.current || settled) return;
    setProblem('');
    inFlight.current = true;
    setBusy(true);
    try {
      const shown = await answerOf(pull, cards[stage.at]);
      clearTimeout(timer.current);
      mistakes.current += 1;
      setRevealed(shown);
      setPraised(null);
      setStage({ ...stage, result: 'shown' });
      input.current?.focus();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  expire.current = () => {
    if (stage.name !== 'card' || settled) return;
    if (inFlight.current) {
      late.current = true;
      return;
    }
    const given = answer.trim();
    if (given && !(stage.result !== null && given === lastSent.current)) void mark(given, true);
    else later(stage.at, true);
  };

  // A typed answer that matches its card's fingerprint is sent at once, as
  // Enter would send it, if the box still holds it and its card is still up. A check that comes back after the keystroke, or is on
  // its way, looks at the box itself when it comes back wrong.
  function typed(text: string) {
    if (settled) return;
    setPraised(null);
    setAnswer(text);
    typedNow.current = text;
    const prints = pull?.fingerprints;
    if (!prints || stage.name !== 'card') return;
    const card = cards[stage.at];
    const showing = stage.showing;
    const checks = checked.current;
    void matches(prints, card, text).then((given) => {
      const current = showings.current === showing && rightAt.current !== showing && checked.current === checks;
      if (given && current && !inFlight.current && normal(card, typedNow.current) === given) send(given);
    });
  }

  function check(event: FormEvent) {
    event.preventDefault();
    if (stage.name !== 'card' || inFlight.current) return;
    if (settled) return next();
    send(answer.trim());
  }

  // A shown card goes to the back of the deck.
  function next() {
    if (stage.name === 'card' && stage.result === 'shown') later(stage.at, false);
  }

  function send(given: string) {
    if (!given) return;
    lastSent.current = given;
    void mark(given, false);
  }

  function advance() {
    if (stage.name !== 'card') return;
    const rest = queue.slice(1);
    setQueue(rest);
    setNotice('');
    if (cards.length - rest.length >= PREFETCH_AT && !upcoming.current) {
      const loading = newDeck();
      loading.catch(() => {
        if (upcoming.current === loading) upcoming.current = null;
      });
      upcoming.current = loading;
    }
    if (rest.length > 0) return show(rest[0]);
    clearTimeout(timer.current);
    const made = mistakes.current;
    setFinish({ deck: decks.current, ms: Math.round(performance.now() - startedAt.current) + made * deck.mistakeSeconds * 1000, mistakes: made });
    setStage({ name: 'done' });
  }

  // Cards are dealt in order and a missed one goes to the back, so a card's
  // place in the deal is its number, whether it is up first or back again.
  function progressOf(): string {
    if (stage.name !== 'card') return '';
    const waiting = queue.filter((at) => at !== stage.at && missed.has(at)).length;
    const place = missed.has(stage.at) ? `Back again: card ${stage.at + 1} of ${cards.length}` : `Card ${stage.at + 1} of ${cards.length}`;
    return waiting > 0 ? `${place} · ${waiting} to come back` : place;
  }

  return {
    deck,
    stage: stage.name,
    card: stage.name === 'card' ? cards[stage.at] : null,
    result: stage.name === 'card' ? stage.result : null,
    praised: stage.name === 'card' ? praised : null,
    shown: revealed,
    answer,
    input,
    busy,
    notice,
    settled,
    type: typed,
    check,
    next,
    skip: () => {
      if (stage.name === 'card' && !inFlight.current) later(stage.at, false);
    },
    giveUp: (answerOf) => void giveUp(answerOf),
    view: { cards: cards.length, progress: progressOf(), showing: stage.name === 'card' ? stage.showing : 0, problem, firstTry, cameBack: missed.size, finish, start: () => void start() },
  };
}

// The deck's panels: Start, the card with its progress and timer around the
// app's face (`children`), the finished deck, the boards, and any problem.
export default function Deck({ play, children }: { play: Play; children: ReactNode }) {
  const { deck, stage, busy, settled } = play;
  const { cards, progress, showing, problem, firstTry, cameBack, finish, start } = play.view;
  const cardMs = deck.cardSeconds * 1000;
  return (
    <>
      {(stage === 'idle' || stage === 'loading') && (
        <section className="panel">
          <button className="primary" onClick={start} disabled={busy}>
            {stage === 'loading' ? 'Making your deck…' : 'Start a deck'}
          </button>
          <p className="hint">{secondsWord(deck.cardSeconds)} a card. A card you miss comes back later, until you have every one right.</p>
        </section>
      )}

      {stage === 'card' && (
        <section className="panel deck" aria-live="polite">
          <p className="progress">{progress}</p>
          <div className={`timer ${settled ? 'stopped' : ''}`} role="timer" aria-label={`${secondsWord(deck.cardSeconds)} a card`}>
            <div className="timer-fill" key={showing} style={{ animationDuration: `${cardMs}ms` }} />
          </div>
          {children}
        </section>
      )}

      {stage === 'done' && (
        <section className="panel">
          <p className="score">
            {firstTry} of {cards} right on the first try
          </p>
          {finish && (
            <p className="total" data-testid="time">
              Time {seconds(finish.ms)}
              {finish.mistakes > 0 && (
                <span className="hint">
                  {' '}
                  ({seconds(finish.ms - finish.mistakes * deck.mistakeSeconds * 1000)} plus {finish.mistakes === 1 ? '1 mistake' : `${finish.mistakes} mistakes`} ×{' '}
                  {deck.mistakeSeconds} s)
                </span>
              )}
            </p>
          )}
          {cameBack > 0 && <p className="hint">{cameBack === 1 ? '1 card' : `${cameBack} cards`} came back for another go.</p>}
          <div className="row">
            <button className="primary" onClick={start} disabled={busy}>
              New deck
            </button>
          </div>
        </section>
      )}

      {stage !== 'card' && <Boards deck={deck} finish={stage === 'done' ? finish : null} />}

      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
