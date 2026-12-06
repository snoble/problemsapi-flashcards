'use client';

// Untimed, encouraging multiple-choice addition game for 4-year-olds.
// Each card comes from a Problems API pull via POST /learner/pull; tapping a
// choice checks it with POST /learner/check using the publishable key and
// pull token. A wrong answer always animates playfully and shows a try-again
// prompt so the child keeps trying until they pick the right number.
// Optional custom countable icon packs are loaded once from POST /grants/read
// using the app's publishable key and exact builtin:countable-icon-pack@1 check.
import { type CSSProperties, useEffect, useRef, useState } from 'react';

import { fetchRetrying, post } from 'flashcards-core/request';
import { type Card, type DeckView, LearnerChecked, LearnerPull, Pull, Refusal } from 'flashcards-core/schemas';

import ThingArt from '@/app/addition/ThingArt';
import { rightMessage, tryAgainMessage } from '@/lib/addition/feedback';
import { type AddendCap, type AdditionProblem, parseAdditionCard } from '@/lib/addition/parse';
import {
  COUNTABLE_ICON_PACK_TYPE,
  countLabel,
  doneCharacters,
  formatPackName,
  GrantedIconPack,
  pairForCard,
  parseCustomIconPack,
  type Thing,
  THINGS,
  welcomePair,
} from '@/lib/addition/things';

type ReadyCard = {
  card: Card;
  problem: AdditionProblem;
};

type Loaded = { pull: Pull; cards: ReadyCard[]; maxAddend: AddendCap };

type LearnerAccess = { apiUrl: string; publishableKey: string };

type CustomPack = { token: string; resource: string; things: readonly Thing[] };

type Feedback =
  | { kind: 'right'; choice: number; attempt: number; message: string }
  | { kind: 'wrong'; choice: number; attempt: number; message: string }
  | null;

type Stage = 'idle' | 'loading' | 'card' | 'done';

const PREFETCH_AT = 4;
const BAD_DECK_MESSAGE = "We couldn't open those puzzles. Tap Let's play! to try a fresh set.";
const ICON_PACK_STORAGE_KEY = 'yichus-addition-icon-pack-v1';

const SPARKLES = [
  { x: '-110px', y: '-55px', color: '#ffd447' },
  { x: '-65px', y: '-85px', color: '#ff6b9d' },
  { x: '0px', y: '-95px', color: '#58c472' },
  { x: '65px', y: '-85px', color: '#5aa9ff' },
  { x: '110px', y: '-55px', color: '#ff9f43' },
  { x: '-90px', y: '-15px', color: '#a855f7' },
  { x: '90px', y: '-15px', color: '#f43f5e' },
  { x: '-35px', y: '-65px', color: '#2dd4bf' },
  { x: '35px', y: '-65px', color: '#facc15' },
] as const;

function readCachedIconPack(): CustomPack | null {
  try {
    const raw = window.localStorage.getItem(ICON_PACK_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as { token?: unknown; resource?: unknown; payload?: unknown };
    if (typeof record.token !== 'string' || !record.token.trim()) return null;
    const resource = typeof record.resource === 'string' && record.resource.trim() ? record.resource : 'custom pictures';
    const pack = parseCustomIconPack(record.payload);
    return pack.ok ? { token: record.token, resource, things: pack.things } : null;
  } catch {
    return null;
  }
}

function writeCachedIconPack(token: string, resource: string, schemaHash: string, payload: unknown) {
  try {
    window.localStorage.setItem(ICON_PACK_STORAGE_KEY, JSON.stringify({ token, resource, schemaHash, payload }));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function clearCachedIconPack() {
  try {
    window.localStorage.removeItem(ICON_PACK_STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}

type IconPackFetchResult =
  | { kind: 'ok'; token: string; resource: string; schemaHash: string; payload: unknown; things: readonly Thing[] }
  | { kind: 'refused'; notice: string }
  | { kind: 'transient' };

async function fetchGrantedIconPack(access: LearnerAccess, token: string): Promise<IconPackFetchResult> {
  try {
    const response = await fetchRetrying(`${access.apiUrl}/grants/read`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${access.publishableKey}`,
      },
      body: JSON.stringify({
        token,
        expected_type: COUNTABLE_ICON_PACK_TYPE,
        expected_schema_hash: null,
      }),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const refused = Refusal.safeParse(body);
      const code = refused.success ? refused.data.code : undefined;
      if (response.status === 401 || response.status === 403) {
        return {
          kind: 'refused',
          notice: "Those custom pictures aren't available — using the default pictures.",
        };
      }
      if (response.status === 404 && code === 'no_grant') {
        return {
          kind: 'refused',
          notice: "Those custom pictures aren't available — using the default pictures.",
        };
      }
      if (response.status === 422 && code === 'type_mismatch') {
        return {
          kind: 'refused',
          notice: "That link isn't a picture pack for this game — using the default pictures.",
        };
      }
      if (response.status === 400 && code === 'invalid') {
        return {
          kind: 'refused',
          notice: "That picture link isn't valid — using the default pictures.",
        };
      }
      return { kind: 'transient' };
    }
    const granted = GrantedIconPack.safeParse(body);
    if (!granted.success) {
      return { kind: 'refused', notice: 'That picture pack could not be read — using the default pictures.' };
    }
    const parsed = parseCustomIconPack(granted.data.payload);
    if (!parsed.ok) {
      return { kind: 'refused', notice: 'That picture pack could not be read — using the default pictures.' };
    }
    return {
      kind: 'ok',
      token,
      resource: granted.data.resource,
      schemaHash: granted.data.schema_hash,
      payload: granted.data.payload,
      things: parsed.things,
    };
  } catch {
    return { kind: 'transient' };
  }
}

async function cardsFor(pull: Pull, maxAddend: AddendCap): Promise<Loaded> {
  const { questions } = await post(LearnerPull, `${pull.apiUrl}/learner/pull`, { token: pull.token }, pull.publishableKey);
  if (questions.length === 0) throw new Error(BAD_DECK_MESSAGE);
  const cards: ReadyCard[] = questions.map((card) => {
    const parsed = parseAdditionCard(card, maxAddend);
    if (!parsed.ok) {
      console.error(`addition (${maxAddend}) card ${card.id}: ${parsed.reason}`);
      throw new Error(BAD_DECK_MESSAGE);
    }
    return { card, problem: parsed.problem };
  });
  return { pull, cards, maxAddend };
}

function ModeSwitch({
  checked,
  disabled,
  onToggle,
}: {
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`mode-switch ${checked ? 'is-on' : ''}`}
      data-testid="up-to-ten-switch"
      disabled={disabled}
      onClick={onToggle}
    >
      <span className="mode-switch-track" aria-hidden="true">
        <span className="mode-switch-thumb" />
      </span>
      <span className="mode-switch-label">Parts up to 10</span>
    </button>
  );
}

function CountingGroup({
  side,
  count,
  thing,
  countedKeys,
  onTapThing,
  celebrating,
  indexOffset,
}: {
  side: 'left' | 'right';
  count: number;
  thing: Thing;
  countedKeys: string[];
  onTapThing: (key: string) => void;
  celebrating: boolean;
  indexOffset: number;
}) {
  return (
    <div className="count-group" data-testid={`group-${side}`} data-thing={thing.id}>
      <div className="thing-cluster">
        {Array.from({ length: count }, (_, i) => {
          const key = `${side}-${i}`;
          const order = countedKeys.indexOf(key) + 1;
          const style = { '--i': indexOffset + i } as CSSProperties;
          return (
            <button
              key={key}
              type="button"
              className={`thing-btn ${order > 0 ? 'is-counted' : ''} ${celebrating ? 'is-celebrating' : ''}`}
              style={style}
              onClick={() => onTapThing(key)}
              aria-pressed={order > 0}
              aria-label={`${thing.singular} ${i + 1}${order > 0 ? `, counted ${order}` : ''}`}
            >
              <ThingArt art={thing.art} className="thing-svg" />
              {order > 0 && (
                <span className="count-dot" aria-hidden="true">
                  {order}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="group-number" data-testid={`${side}-count`}>
        {count}
      </p>
      <p className="group-caption">{countLabel(thing, count)}</p>
    </div>
  );
}

export default function Addition({
  deck,
  bigDeck,
  firstPull,
  access = null,
}: {
  deck: DeckView;
  bigDeck: DeckView;
  firstPull: Promise<Pull | null>;
  access?: LearnerAccess | null;
}) {
  const [upToTen, setUpToTen] = useState(false);
  const [stage, setStage] = useState<Stage>('idle');
  const [pull, setPull] = useState<Pull | null>(null);
  const [cards, setCards] = useState<ReadyCard[]>([]);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [triedWrong, setTriedWrong] = useState<number[]>([]);
  const [wrongCount, setWrongCount] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [countedKeys, setCountedKeys] = useState<string[]>([]);
  const [doneCountedKeys, setDoneCountedKeys] = useState<string[]>([]);
  const [customPack, setCustomPack] = useState<CustomPack | null>(null);
  const [roundThings, setRoundThings] = useState<readonly Thing[]>(THINGS);
  const [iconLoading, setIconLoading] = useState(false);
  const [iconNotice, setIconNotice] = useState('');

  const upcoming = useRef<{ slug: string; promise: Promise<Loaded> } | null>(null);
  const playing = useRef<{ targetDeck: DeckView; maxAddend: AddendCap }>({ targetDeck: deck, maxAddend: 5 });
  const usedFirst = useRef(false);
  const inFlight = useRef(false);
  const iconPackGen = useRef(0);
  const customPackRef = useRef<CustomPack | null>(null);
  const nextButton = useRef<HTMLButtonElement>(null);

  const activeDeck = upToTen ? bigDeck : deck;
  const activeMaxAddend: AddendCap = upToTen ? 10 : 5;
  const welcomeThings = customPack?.things ?? THINGS;
  const [welcomeLeft, welcomeRight] = welcomePair(welcomeThings);
  const current = stage === 'card' ? cards[at] ?? null : null;
  const currentPair = current ? pairForCard(current.card.id, at, roundThings) : null;
  const solved = feedback?.kind === 'right';

  const newDeck = async (targetDeck: DeckView, maxAddend: AddendCap) =>
    cardsFor(await post(Pull, '/api/deck', { deck: targetDeck.slug }), maxAddend);

  function useDefaultPictures() {
    iconPackGen.current += 1;
    clearCachedIconPack();
    setIconLoading(false);
    customPackRef.current = null;
    setCustomPack(null);
    setIconNotice('');
    const url = new URL(window.location.href);
    if (url.searchParams.has('icons')) {
      url.searchParams.delete('icons');
      window.history.replaceState(null, '', url.toString());
    }
  }

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('icons')?.trim() ?? '';
    if (!fromUrl) return;
    const gen = ++iconPackGen.current;
    let active = true;

    if (!access) {
      void Promise.resolve().then(() => {
        if (!active || iconPackGen.current !== gen) return;
        setIconNotice("Custom pictures aren't available on this server right now — using the default pictures.");
      });
      return () => {
        active = false;
        iconPackGen.current += 1;
      };
    }

    const cached = readCachedIconPack();
    const cachedForToken = cached && cached.token === fromUrl ? cached : null;
    let settled = false;

    const setLoadedPack = (pack: CustomPack | null) => {
      customPackRef.current = pack;
      setCustomPack(pack);
    };

    void Promise.resolve().then(() => {
      if (!active || settled || iconPackGen.current !== gen) return;
      if (cachedForToken) {
        setLoadedPack(cachedForToken);
      } else {
        setIconLoading(true);
      }
    });

    void fetchGrantedIconPack(access, fromUrl).then((result) => {
      if (!active || iconPackGen.current !== gen) return;
      settled = true;
      if (result.kind === 'ok') {
        writeCachedIconPack(result.token, result.resource, result.schemaHash, result.payload);
        setLoadedPack({ token: result.token, resource: result.resource, things: result.things });
        setIconNotice('');
      } else if (result.kind === 'refused') {
        if (cachedForToken) clearCachedIconPack();
        setLoadedPack(null);
        setIconNotice(result.notice);
      } else if (cachedForToken) {
        setLoadedPack(cachedForToken);
        setIconNotice('');
      } else {
        setLoadedPack(null);
        setIconNotice("Couldn't reach custom pictures right now — using the default pictures.");
      }
      setIconLoading(false);
    });

    return () => {
      active = false;
      iconPackGen.current += 1;
    };
  }, [access]);

  useEffect(() => {
    if (solved) nextButton.current?.focus({ preventScroll: true });
  }, [solved, at]);

  function resetCardState() {
    setFeedback(null);
    setTriedWrong([]);
    setWrongCount(0);
    setAttempt(0);
    setCountedKeys([]);
    setProblem('');
  }

  async function nextDeck(targetDeck: DeckView, maxAddend: AddendCap): Promise<Loaded> {
    const ready = upcoming.current;
    upcoming.current = null;
    if (ready && ready.slug === targetDeck.slug) {
      return ready.promise.catch(() => newDeck(targetDeck, maxAddend));
    }
    if (targetDeck.slug === deck.slug && !usedFirst.current) {
      usedFirst.current = true;
      const made = await firstPull;
      return made ? cardsFor(made, 5) : newDeck(deck, 5);
    }
    return newDeck(targetDeck, maxAddend);
  }

  async function start() {
    const targetDeck = activeDeck;
    const targetMaxAddend = activeMaxAddend;
    playing.current = { targetDeck, maxAddend: targetMaxAddend };
    setProblem('');
    setBusy(true);
    setStage('loading');
    try {
      const loaded = await nextDeck(targetDeck, targetMaxAddend);
      window.scrollTo(0, 0);
      setRoundThings(customPackRef.current?.things ?? THINGS);
      setPull(loaded.pull);
      setCards(loaded.cards);
      setAt(0);
      setDoneCountedKeys([]);
      resetCardState();
      setStage('card');
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
      setStage('idle');
    } finally {
      setBusy(false);
    }
  }

  async function choose(value: number) {
    if (!current || !pull || solved || inFlight.current) return;
    setProblem('');
    // If the child taps a choice already marked wrong by the API on this card,
    // replay the encouraging wiggle and try-again prompt without spending
    // another /learner/check call.
    if (triedWrong.includes(value)) {
      const nextAttempt = attempt + 1;
      const nextWrong = wrongCount + 1;
      setAttempt(nextAttempt);
      setWrongCount(nextWrong);
      setFeedback({ kind: 'wrong', choice: value, attempt: nextAttempt, message: tryAgainMessage(nextWrong) });
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      const { marks } = await post(
        LearnerChecked,
        `${pull.apiUrl}/learner/check`,
        { token: pull.token, by_question: [{ question: current.card.id, answer: String(value) }] },
        pull.publishableKey,
      );
      const found = marks.find((m) => m.question === current.card.id);
      if (!found) throw new Error('Could not check that answer right now. Try tapping again!');
      const nextAttempt = attempt + 1;
      setAttempt(nextAttempt);
      if (found.correct) {
        const message = rightMessage(current.problem.left, current.problem.right, value, at);
        setFeedback({ kind: 'right', choice: value, attempt: nextAttempt, message });
      } else {
        const nextWrong = wrongCount + 1;
        setWrongCount(nextWrong);
        setTriedWrong((prev) => (prev.includes(value) ? prev : [...prev, value]));
        setFeedback({ kind: 'wrong', choice: value, attempt: nextAttempt, message: tryAgainMessage(nextWrong) });
      }
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function advance() {
    if (!current || !solved) return;
    const nextIndex = at + 1;
    if (nextIndex >= PREFETCH_AT && !upcoming.current) {
      const { targetDeck, maxAddend } = playing.current;
      const promise = newDeck(targetDeck, maxAddend);
      const entry = { slug: targetDeck.slug, promise };
      promise.catch(() => {
        if (upcoming.current === entry) upcoming.current = null;
      });
      upcoming.current = entry;
    }
    if (nextIndex < cards.length) {
      setAt(nextIndex);
      resetCardState();
    } else {
      setDoneCountedKeys([]);
      setStage('done');
    }
  }

  function toggleThing(key: string) {
    setCountedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  function toggleDoneCharacter(key: string) {
    setDoneCountedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  function toggleMode() {
    setUpToTen((v) => !v);
    setProblem('');
  }

  const celebrationFriends = stage === 'done' ? doneCharacters(cards.length, roundThings) : [];
  const doneHint =
    doneCountedKeys.length === 0
      ? 'Tap each dancing friend to count them!'
      : doneCountedKeys.length < cards.length
        ? `You counted ${doneCountedKeys.length} of ${cards.length}! Keep tapping!`
        : `You counted all ${cards.length} dancing friends!`;

  return (
    <>
      {(stage === 'idle' || stage === 'loading') && (
        <section className="panel addition-panel welcome-panel">
          <div className="welcome-art" aria-hidden="true">
            <ThingArt art={welcomeLeft.art} className="welcome-svg" />
            <span className="welcome-plus">+</span>
            <ThingArt art={welcomeRight.art} className="welcome-svg" />
          </div>
          <div className="play-controls">
            <button className="primary big-cta" onClick={() => void start()} disabled={busy}>
              {stage === 'loading' ? 'Getting your puzzles…' : "Let's play!"}
            </button>
            <ModeSwitch checked={upToTen} disabled={busy} onToggle={toggleMode} />
          </div>
          <p className="hint" data-testid="mode-hint">
            {upToTen
              ? '8 playful puzzles with parts up to 10 (totals up to 20), no timer — take all the time you need!'
              : '8 playful puzzles with parts up to 5 (totals up to 10), no timer — take all the time you need!'}
          </p>
          {(iconLoading || customPack || iconNotice) && (
            <div className="icon-pack-bar" data-testid="icon-pack-bar">
              {iconLoading ? (
                <p className="icon-pack-status">Loading custom pictures…</p>
              ) : customPack ? (
                <p className="icon-pack-status" data-testid="custom-icons-status">
                  Using {formatPackName(customPack.resource)} ·{' '}
                  <button
                    type="button"
                    className="icon-pack-link"
                    onClick={useDefaultPictures}
                    data-testid="use-default-icons"
                  >
                    Use default pictures
                  </button>
                </p>
              ) : null}
              {iconNotice && (
                <p className="icon-pack-notice" role="status" data-testid="icon-pack-notice">
                  {iconNotice}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {stage === 'card' && current && currentPair && (
        <section className="panel deck addition-panel" aria-live="polite">
          <div className="card-top">
            <div className="progress-head">
              <div className="stars-row" aria-label={`Puzzle ${at + 1} of ${cards.length}`}>
                {cards.map((item, i) => {
                  const earned = i < at || (i === at && solved);
                  const active = i === at;
                  return (
                    <span
                      key={item.card.id}
                      className={`progress-star ${earned ? 'is-earned' : ''} ${active ? 'is-active' : ''}`}
                      aria-hidden="true"
                    >
                      ★
                    </span>
                  );
                })}
              </div>
              <p className="progress">
                Puzzle {at + 1} of {cards.length}
              </p>
            </div>

            <div className="equation-wrap">
              {solved && (
                <div className="celebration-burst" key={`burst-${at}-${attempt}`} data-testid="celebration-burst" aria-hidden="true">
                  {SPARKLES.map((s, i) => (
                    <span
                      key={i}
                      className="sparkle"
                      style={{ '--tx': s.x, '--ty': s.y, '--c': s.color } as CSSProperties}
                    >
                      ★
                    </span>
                  ))}
                </div>
              )}
              <p className={`addition-equation ${solved ? 'is-solved' : ''}`} data-testid="question" data-prompt={current.card.prompt}>
                <span>{current.problem.left}</span>
                <span className="eq-plus">+</span>
                <span>{current.problem.right}</span>
                {solved && (
                  <>
                    {' '}
                    <span className="eq-result" data-testid="solved-sum">
                      = {feedback.choice}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div
            key={feedback?.kind === 'wrong' ? `nudge-${attempt}` : 'steady'}
            className={`counting-stage ${current.problem.left > 5 || current.problem.right > 5 ? 'is-large-count' : ''} ${feedback?.kind === 'wrong' ? 'is-nudge' : ''}`}
            data-testid="counting-stage"
          >
            <CountingGroup
              side="left"
              count={current.problem.left}
              thing={currentPair[0]}
              countedKeys={countedKeys}
              onTapThing={toggleThing}
              celebrating={solved}
              indexOffset={0}
            />
            <span className="stage-plus" aria-hidden="true">
              +
            </span>
            <CountingGroup
              side="right"
              count={current.problem.right}
              thing={currentPair[1]}
              countedKeys={countedKeys}
              onTapThing={toggleThing}
              celebrating={solved}
              indexOffset={current.problem.left}
            />
          </div>

          <div className="card-controls">
            <div className="choices-grid" role="group" aria-label="Choose an answer">
              {current.problem.choices.map((choice) => {
                const isWinning = solved && feedback.choice === choice;
                const isLatestWrong = feedback?.kind === 'wrong' && feedback.choice === choice;
                const wasTried = triedWrong.includes(choice);
                const classes = [
                  'choice-btn',
                  isWinning ? 'is-right' : '',
                  isLatestWrong ? 'is-wiggle' : '',
                  wasTried && !isWinning ? 'is-tried' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <button
                    key={isLatestWrong ? `${choice}-wiggle-${attempt}` : String(choice)}
                    type="button"
                    className={classes}
                    data-testid={`choice-${choice}`}
                    aria-label={`Choose ${choice}`}
                    disabled={busy || solved}
                    onClick={() => void choose(choice)}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>

            <div className={`feedback-footer ${solved ? 'is-solved' : ''}`}>
              <p
                key={feedback ? `fb-${feedback.kind}-${feedback.attempt}` : 'fb-idle'}
                className={`kid-feedback ${feedback ? `is-${feedback.kind}` : ''}`}
                role="status"
                data-testid="feedback"
                data-outcome={feedback?.kind ?? 'none'}
                data-attempt={feedback?.attempt ?? 0}
              >
                {feedback ? feedback.message : 'Tap the pictures to count, then pick your answer!'}
              </p>

              {solved && (
                <button ref={nextButton} className="primary big-cta next-btn" onClick={advance}>
                  {at + 1 < cards.length ? 'Next puzzle' : 'See my friends!'}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {stage === 'done' && (
        <section className="panel addition-panel done-panel" data-testid="done-panel">
          <div className="done-characters" data-testid="done-characters" role="group" aria-label="Tap each dancing character to count">
            {celebrationFriends.map((thing, i) => {
              const key = `done-${i}`;
              const order = doneCountedKeys.indexOf(key) + 1;
              return (
                <button
                  key={key}
                  type="button"
                  className={`thing-btn done-character is-dancing ${order > 0 ? 'is-counted' : ''}`}
                  style={{ '--i': i } as CSSProperties}
                  onClick={() => toggleDoneCharacter(key)}
                  aria-pressed={order > 0}
                  aria-label={`${thing.singular} ${i + 1}${order > 0 ? `, counted ${order}` : ''}`}
                  data-testid={`done-character-${i}`}
                  data-thing={thing.id}
                >
                  <ThingArt art={thing.art} className="thing-svg" />
                  {order > 0 && (
                    <span className="count-dot" aria-hidden="true">
                      {order}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="score">Hooray! You solved all {cards.length} puzzles!</p>
          <p className="hint" data-testid="done-count-hint" role="status">
            {doneHint}
          </p>
          <div className="play-controls">
            <button className="primary big-cta" onClick={() => void start()} disabled={busy}>
              Play again
            </button>
            <ModeSwitch checked={upToTen} disabled={busy} onToggle={toggleMode} />
          </div>
        </section>
      )}

      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
