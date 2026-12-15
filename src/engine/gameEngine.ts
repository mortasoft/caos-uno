import type {
  Card,
  CardColor,
  ChaosRules,
  GameEvent,
  GameState,
  LobbyConfig,
  Player,
} from '../types/game';
import { createDeck, drawCards, shuffle } from './deck';
import {
  canPlayCard,
  getNextPlayerIndex,
  isNumberCard,
  rotateHands,
} from './rules';

const BOT_AVATARS = ['⚡', '🦊', '🎭', '👾'];
const HUMAN_AVATARS = ['🔥', '🌟', '💎', '🎲'];

const COLOR_LABELS_ES: Record<CardColor, string> = {
  red: 'Rojo',
  blue: 'Azul',
  green: 'Verde',
  yellow: 'Amarillo',
};

let eventSeq = 1;
function makeEvent(
  type: GameEvent['type'],
  message: string,
  accentColor?: CardColor,
): GameEvent {
  return {
    id: eventSeq++,
    type,
    message,
    accentColor,
  };
}

function cardLabel(card: Card): string {
  switch (card.value) {
    case 'skip':
      return 'Salto';
    case 'reverse':
      return 'Reversa';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'Comodín';
    case 'wild4':
      return '+4';
    default:
      return card.value;
  }
}

export function createGame(config: LobbyConfig): GameState {
  let deck = shuffle(createDeck());
  const players: Player[] = [];

  for (let i = 0; i < config.playerCount; i++) {
    const isBot = config.mode === 'ai' && i > 0;
    const defaultName = isBot ? `Bot ${i}` : `Jugador ${i + 1}`;
    const rawName = config.playerNames[i]?.trim();
    const hand = deck.splice(0, 7);

    players.push({
      id: `p-${i + 1}`,
      name: rawName && rawName.length > 0 ? rawName : defaultName,
      avatar: isBot
        ? BOT_AVATARS[i % BOT_AVATARS.length]
        : HUMAN_AVATARS[i % HUMAN_AVATARS.length],
      isBot,
      hand,
      calledUno: false,
    });
  }

  return buildInitialGameState(players, deck, config.rules, config.mode, config.aiDifficulty);
}

export function createOnlineGame(
  members: { id: string; name: string; avatar: string }[],
  rules: ChaosRules,
): GameState {
  const deck = shuffle(createDeck());
  const players: Player[] = members.map((member) => ({
    id: member.id,
    name: member.name,
    avatar: member.avatar,
    isBot: false,
    hand: deck.splice(0, 7),
    calledUno: false,
  }));

  return buildInitialGameState(players, deck, rules, 'online', 'normal');
}

function buildInitialGameState(
  players: Player[],
  initialDeck: Card[],
  rules: ChaosRules,
  mode: GameState['mode'],
  aiDifficulty: GameState['aiDifficulty'],
): GameState {
  let deck = [...initialDeck];
  // Pick first numeric card as clean opening discard
  const openingIdx = deck.findIndex((c) => isNumberCard(c));
  const firstCard =
    openingIdx >= 0 ? deck.splice(openingIdx, 1)[0] : deck.pop()!;

  if (openingIdx > 0) {
    deck = shuffle(deck);
  }

  const activeColor: CardColor =
    firstCard.color === 'wild' ? 'red' : firstCard.color;

  return {
    phase: 'playing',
    players,
    currentPlayerIndex: 0,
    direction: 1,
    drawPile: deck,
    discardPile: [firstCard],
    activeColor,
    pendingDraw: 0,
    pendingDrawSource: null,
    drawnPlayableCardId: null,
    rules: { ...rules },
    mode,
    aiDifficulty,
    winnerId: null,
    lastEvent: makeEvent(
      'play',
      `¡Empieza ${players[0].name}! Carta inicial: ${cardLabel(firstCard)} ${COLOR_LABELS_ES[activeColor]}`,
      activeColor,
    ),
    turnId: 1,
    paused: false,
    stats: {
      turnsPlayed: 0,
      cardsDrawnTotal: 0,
      maxStackChain: 0,
      handSwaps: 0,
      unoCalls: 0,
      timeouts: 0,
    },
  };
}

function advanceTurn(
  state: GameState,
  nextIndex: number,
  overridePhase?: GameState['phase'],
): GameState {
  return {
    ...state,
    phase: overridePhase ?? 'playing',
    currentPlayerIndex: nextIndex,
    drawnPlayableCardId: null,
    turnId: state.turnId + 1,
  };
}

export function playCard(
  state: GameState,
  playerId: string,
  cardId: string,
  chosenColor?: CardColor,
): GameState {
  if (state.phase !== 'playing') {
    return state;
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    return state;
  }

  const cardIndex = currentPlayer.hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) {
    return state;
  }

  const card = currentPlayer.hand[cardIndex];
  if (!canPlayCard(card, state)) {
    return state;
  }

  if (card.color === 'wild' && !chosenColor) {
    return state;
  }

  const nextColor: CardColor =
    card.color === 'wild' ? chosenColor! : card.color;

  const remainingHand = currentPlayer.hand.filter((c) => c.id !== cardId);
  let nextPlayers = state.players.map((p, idx) =>
    idx === state.currentPlayerIndex
      ? {
          ...p,
          hand: remainingHand,
          calledUno: remainingHand.length > 1 ? false : p.calledUno,
        }
      : p,
  );

  const nextDiscardPile = [...state.discardPile, card];
  let nextDrawPile = [...state.drawPile];
  let nextDirection = state.direction;
  let nextPendingDraw = state.pendingDraw;
  let nextPendingSource = state.pendingDrawSource;
  let nextStats = {
    ...state.stats,
    turnsPlayed: state.stats.turnsPlayed + 1,
  };

  // Immediate win check BEFORE any 0-swap or draw effects
  if (remainingHand.length === 0) {
    return {
      ...state,
      phase: 'finished',
      players: nextPlayers,
      drawPile: nextDrawPile,
      discardPile: nextDiscardPile,
      activeColor: nextColor,
      pendingDraw: 0,
      pendingDrawSource: null,
      drawnPlayableCardId: null,
      winnerId: currentPlayer.id,
      lastEvent: makeEvent(
        'win',
        `¡${currentPlayer.name} gana la partida!`,
        nextColor,
      ),
      stats: nextStats,
    };
  }

  let step = 1;
  let event: GameEvent = makeEvent(
    'play',
    `${currentPlayer.name} jugó ${cardLabel(card)} ${COLOR_LABELS_ES[nextColor]}`,
    nextColor,
  );

  if (card.value === '0' && state.rules.zeroSwapHands) {
    nextPlayers = rotateHands(nextPlayers, nextDirection);
    nextStats.handSwaps += 1;
    event = makeEvent(
      'swap',
      `¡CAMBIO DE MANOS! ${currentPlayer.name} jugó un 0`,
      nextColor,
    );
  } else if (card.value === 'reverse') {
    if (nextPlayers.length === 2) {
      step = 2;
      event = makeEvent(
        'reverse',
        `¡Reversa! ${currentPlayer.name} vuelve a jugar`,
        nextColor,
      );
    } else {
      nextDirection = (nextDirection * -1) as 1 | -1;
      event = makeEvent(
        'reverse',
        `¡Cambio de sentido por ${currentPlayer.name}!`,
        nextColor,
      );
    }
  } else if (card.value === 'skip') {
    step = 2;
    const skippedIdx = getNextPlayerIndex(
      state.currentPlayerIndex,
      nextDirection,
      nextPlayers.length,
      1,
    );
    event = makeEvent(
      'skip',
      `¡Salto! ${nextPlayers[skippedIdx].name} pierde su turno`,
      nextColor,
    );
  } else if (card.value === 'draw2') {
    if (state.rules.stackDraw) {
      nextPendingDraw += 2;
      nextPendingSource = 'draw2';
      if (nextPendingDraw > nextStats.maxStackChain) {
        nextStats.maxStackChain = nextPendingDraw;
      }
      event = makeEvent(
        'stack',
        `¡ACUMULACIÓN +${nextPendingDraw}!`,
        nextColor,
      );
    } else {
      const targetIdx = getNextPlayerIndex(
        state.currentPlayerIndex,
        nextDirection,
        nextPlayers.length,
        1,
      );
      const res = drawCards(nextDrawPile, nextDiscardPile, 2);
      nextDrawPile = res.drawPile;
      // Preserve discardPile updates if reshuffled
      nextDiscardPile.splice(0, nextDiscardPile.length, ...res.discardPile);
      nextPlayers = nextPlayers.map((p, idx) =>
        idx === targetIdx
          ? { ...p, hand: [...p.hand, ...res.drawn], calledUno: false }
          : p,
      );
      nextStats.cardsDrawnTotal += res.drawn.length;
      step = 2;
      event = makeEvent(
        'draw',
        `${nextPlayers[targetIdx].name} roba +2 y pierde turno`,
        nextColor,
      );
    }
  } else if (card.value === 'wild4') {
    if (state.rules.stackDraw) {
      nextPendingDraw += 4;
      nextPendingSource = 'wild4';
      if (nextPendingDraw > nextStats.maxStackChain) {
        nextStats.maxStackChain = nextPendingDraw;
      }
      event = makeEvent(
        'stack',
        `¡CAOS +${nextPendingDraw} (${COLOR_LABELS_ES[nextColor]})!`,
        nextColor,
      );
    } else {
      const targetIdx = getNextPlayerIndex(
        state.currentPlayerIndex,
        nextDirection,
        nextPlayers.length,
        1,
      );
      const res = drawCards(nextDrawPile, nextDiscardPile, 4);
      nextDrawPile = res.drawPile;
      nextDiscardPile.splice(0, nextDiscardPile.length, ...res.discardPile);
      nextPlayers = nextPlayers.map((p, idx) =>
        idx === targetIdx
          ? { ...p, hand: [...p.hand, ...res.drawn], calledUno: false }
          : p,
      );
      nextStats.cardsDrawnTotal += res.drawn.length;
      step = 2;
      event = makeEvent(
        'draw',
        `${nextPlayers[targetIdx].name} roba +4 y cambia a ${COLOR_LABELS_ES[nextColor]}`,
        nextColor,
      );
    }
  }

  const nextIdx = getNextPlayerIndex(
    state.currentPlayerIndex,
    nextDirection,
    nextPlayers.length,
    step,
  );

  const updatedState: GameState = {
    ...state,
    players: nextPlayers,
    direction: nextDirection,
    drawPile: nextDrawPile,
    discardPile: nextDiscardPile,
    activeColor: nextColor,
    pendingDraw: nextPendingDraw,
    pendingDrawSource: nextPendingSource,
    drawnPlayableCardId: null,
    lastEvent: event,
    stats: nextStats,
  };

  return advanceTurn(updatedState, nextIdx);
}

export function drawAction(state: GameState, playerId: string): GameState {
  if (state.phase !== 'playing') {
    return state;
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    return state;
  }

  // Cannot draw again if player already drew a playable card this turn
  if (state.drawnPlayableCardId) {
    return state;
  }

  // Case 1: Resolving pending +N stack
  if (state.pendingDraw > 0) {
    const count = state.pendingDraw;
    const res = drawCards(state.drawPile, state.discardPile, count);
    const nextPlayers = state.players.map((p, idx) =>
      idx === state.currentPlayerIndex
        ? { ...p, hand: [...p.hand, ...res.drawn], calledUno: false }
        : p,
    );
    const nextIdx = getNextPlayerIndex(
      state.currentPlayerIndex,
      state.direction,
      nextPlayers.length,
      1,
    );

    return advanceTurn(
      {
        ...state,
        players: nextPlayers,
        drawPile: res.drawPile,
        discardPile: res.discardPile,
        pendingDraw: 0,
        pendingDrawSource: null,
        lastEvent: makeEvent(
          'draw',
          `${currentPlayer.name} se come +${res.drawn.length} cartas`,
          state.activeColor,
        ),
        stats: {
          ...state.stats,
          cardsDrawnTotal: state.stats.cardsDrawnTotal + res.drawn.length,
        },
      },
      nextIdx,
    );
  }

  // Case 2: Draw until playable
  if (state.rules.drawUntilPlayable) {
    let nextDraw = [...state.drawPile];
    let nextDiscard = [...state.discardPile];
    const drawnCards: Card[] = [];
    let playableDrawn: Card | null = null;

    while (true) {
      const res = drawCards(nextDraw, nextDiscard, 1);
      nextDraw = res.drawPile;
      nextDiscard = res.discardPile;
      if (res.drawn.length === 0) {
        break;
      }
      const card = res.drawn[0];
      drawnCards.push(card);
      if (canPlayCard(card, state)) {
        playableDrawn = card;
        break;
      }
    }

    const nextPlayers = state.players.map((p, idx) =>
      idx === state.currentPlayerIndex
        ? {
            ...p,
            hand: [...p.hand, ...drawnCards],
            calledUno: drawnCards.length > 0 ? false : p.calledUno,
          }
        : p,
    );

    if (playableDrawn) {
      return {
        ...state,
        players: nextPlayers,
        drawPile: nextDraw,
        discardPile: nextDiscard,
        drawnPlayableCardId: playableDrawn.id,
        lastEvent: makeEvent(
          'draw',
          `${currentPlayer.name} robó ${drawnCards.length} ${drawnCards.length === 1 ? 'carta' : 'cartas'} hasta poder jugar`,
          state.activeColor,
        ),
        stats: {
          ...state.stats,
          cardsDrawnTotal: state.stats.cardsDrawnTotal + drawnCards.length,
        },
      };
    }

    const nextIdx = getNextPlayerIndex(
      state.currentPlayerIndex,
      state.direction,
      nextPlayers.length,
      1,
    );

    return advanceTurn(
      {
        ...state,
        players: nextPlayers,
        drawPile: nextDraw,
        discardPile: nextDiscard,
        lastEvent: makeEvent(
          'draw',
          `Mazo agotado: ${currentPlayer.name} pasa turno`,
          state.activeColor,
        ),
        stats: {
          ...state.stats,
          cardsDrawnTotal: state.stats.cardsDrawnTotal + drawnCards.length,
        },
      },
      nextIdx,
    );
  }

  // Case 3: Classic draw 1
  const res = drawCards(state.drawPile, state.discardPile, 1);
  if (res.drawn.length === 0) {
    const nextIdx = getNextPlayerIndex(
      state.currentPlayerIndex,
      state.direction,
      state.players.length,
      1,
    );
    return advanceTurn(
      {
        ...state,
        lastEvent: makeEvent('draw', `Mazo vacío: ${currentPlayer.name} pasa`),
      },
      nextIdx,
    );
  }

  const drawnCard = res.drawn[0];
  const nextPlayers = state.players.map((p, idx) =>
    idx === state.currentPlayerIndex
      ? { ...p, hand: [...p.hand, drawnCard], calledUno: false }
      : p,
  );

  if (canPlayCard(drawnCard, state)) {
    return {
      ...state,
      players: nextPlayers,
      drawPile: res.drawPile,
      discardPile: res.discardPile,
      drawnPlayableCardId: drawnCard.id,
      lastEvent: makeEvent(
        'draw',
        `${currentPlayer.name} robó 1 carta jugable`,
        state.activeColor,
      ),
      stats: {
        ...state.stats,
        cardsDrawnTotal: state.stats.cardsDrawnTotal + 1,
      },
    };
  }

  const nextIdx = getNextPlayerIndex(
    state.currentPlayerIndex,
    state.direction,
    nextPlayers.length,
    1,
  );

  return advanceTurn(
    {
      ...state,
      players: nextPlayers,
      drawPile: res.drawPile,
      discardPile: res.discardPile,
      lastEvent: makeEvent(
        'draw',
        `${currentPlayer.name} robó 1 carta`,
        state.activeColor,
      ),
      stats: {
        ...state.stats,
        cardsDrawnTotal: state.stats.cardsDrawnTotal + 1,
      },
    },
    nextIdx,
  );
}

export function passTurnAfterDraw(
  state: GameState,
  playerId: string,
): GameState {
  if (state.phase !== 'playing' || !state.drawnPlayableCardId) {
    return state;
  }
  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.id !== playerId) {
    return state;
  }

  const nextIdx = getNextPlayerIndex(
    state.currentPlayerIndex,
    state.direction,
    state.players.length,
    1,
  );

  return advanceTurn(
    {
      ...state,
      lastEvent: makeEvent(
        'play',
        `${currentPlayer.name} pasó su turno`,
        state.activeColor,
      ),
    },
    nextIdx,
  );
}

export function handleSpeedTimeout(state: GameState): GameState {
  if (state.phase !== 'playing' || state.paused) {
    return state;
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer) {
    return state;
  }

  if (state.pendingDraw > 0) {
    const afterDraw = drawAction(state, currentPlayer.id);
    return {
      ...afterDraw,
      lastEvent: makeEvent(
        'timeout',
        `¡Tiempo agotado! ${currentPlayer.name} roba +${state.pendingDraw}`,
        state.activeColor,
      ),
      stats: {
        ...afterDraw.stats,
        timeouts: afterDraw.stats.timeouts + 1,
      },
    };
  }

  const res = drawCards(state.drawPile, state.discardPile, 1);
  const nextPlayers = state.players.map((p, idx) =>
    idx === state.currentPlayerIndex
      ? { ...p, hand: [...p.hand, ...res.drawn], calledUno: false }
      : p,
  );
  const nextIdx = getNextPlayerIndex(
    state.currentPlayerIndex,
    state.direction,
    nextPlayers.length,
    1,
  );

  return advanceTurn(
    {
      ...state,
      players: nextPlayers,
      drawPile: res.drawPile,
      discardPile: res.discardPile,
      lastEvent: makeEvent(
        'timeout',
        `¡Tiempo agotado! ${currentPlayer.name} +1 carta`,
        state.activeColor,
      ),
      stats: {
        ...state.stats,
        cardsDrawnTotal: state.stats.cardsDrawnTotal + res.drawn.length,
        timeouts: state.stats.timeouts + 1,
      },
    },
    nextIdx,
  );
}

export function callUno(state: GameState, playerId: string): GameState {
  if (state.phase === 'finished') {
    return state;
  }
  const idx = state.players.findIndex((p) => p.id === playerId);
  if (idx === -1) {
    return state;
  }
  const target = state.players[idx];
  if (target.hand.length > 2 || target.calledUno) {
    return state;
  }

  const nextPlayers = state.players.map((p, i) =>
    i === idx ? { ...p, calledUno: true } : p,
  );

  return {
    ...state,
    players: nextPlayers,
    lastEvent: makeEvent('uno', `¡UNO! ${target.name} gritó ¡UNO!`, state.activeColor),
    stats: {
      ...state.stats,
      unoCalls: state.stats.unoCalls + 1,
    },
  };
}

export function catchUnoFailure(
  state: GameState,
  targetPlayerId: string,
  catcherId: string,
): GameState {
  if (state.phase !== 'playing' || targetPlayerId === catcherId) {
    return state;
  }

  const targetIdx = state.players.findIndex((p) => p.id === targetPlayerId);
  const catcher = state.players.find((p) => p.id === catcherId);
  if (targetIdx === -1 || !catcher) {
    return state;
  }

  const target = state.players[targetIdx];
  if (target.hand.length !== 1 || target.calledUno) {
    return state;
  }

  const res = drawCards(state.drawPile, state.discardPile, 2);
  const nextPlayers = state.players.map((p, i) =>
    i === targetIdx
      ? { ...p, hand: [...p.hand, ...res.drawn], calledUno: false }
      : p,
  );

  return {
    ...state,
    players: nextPlayers,
    drawPile: res.drawPile,
    discardPile: res.discardPile,
    lastEvent: makeEvent(
      'catch',
      `¡${catcher.name} atrapó a ${target.name} sin decir UNO! +2`,
      state.activeColor,
    ),
    stats: {
      ...state.stats,
      cardsDrawnTotal: state.stats.cardsDrawnTotal + res.drawn.length,
    },
  };
}

export function togglePause(state: GameState): GameState {
  if (state.phase === 'finished') {
    return state;
  }
  return {
    ...state,
    paused: !state.paused,
  };
}
