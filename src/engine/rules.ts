import type { Card, CardValue, GameState, Player } from '../types/game';

const NUMBER_SET = new Set<CardValue>([
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
]);

export function isNumberCard(card: Card): boolean {
  return NUMBER_SET.has(card.value);
}

export function getTopDiscard(state: GameState): Card {
  return state.discardPile[state.discardPile.length - 1];
}

export function canPlayCard(card: Card, state: GameState): boolean {
  if (state.phase !== 'playing') {
    return false;
  }

  if (state.pendingDraw > 0) {
    if (!state.rules.stackDraw) {
      return false;
    }
    if (state.pendingDrawSource === 'draw2') {
      return card.value === 'draw2' || card.value === 'wild4';
    }
    if (state.pendingDrawSource === 'wild4') {
      return card.value === 'wild4';
    }
    return false;
  }

  if (state.drawnPlayableCardId) {
    return card.id === state.drawnPlayableCardId;
  }

  const top = getTopDiscard(state);
  if (card.color === 'wild') {
    return true;
  }
  return card.color === state.activeColor || card.value === top.value;
}

export function getPlayableCards(hand: readonly Card[], state: GameState): Card[] {
  return hand.filter((card) => canPlayCard(card, state));
}

export function getNextPlayerIndex(
  current: number,
  direction: 1 | -1,
  count: number,
  step = 1,
): number {
  return (((current + direction * step) % count) + count) % count;
}

/**
 * Rotates all players' hands in the current direction of play.
 * Resets `calledUno` to false so any player receiving a 1-card hand can call UNO.
 */
export function rotateHands(
  players: readonly Player[],
  direction: 1 | -1,
): Player[] {
  const n = players.length;
  return players.map((player, index) => {
    const sourceIndex =
      direction === 1 ? (index - 1 + n) % n : (index + 1) % n;
    return {
      ...player,
      hand: [...players[sourceIndex].hand],
      calledUno: false,
    };
  });
}

export function calculateHandPoints(hand: readonly Card[]): number {
  return hand.reduce((sum, card) => {
    if (NUMBER_SET.has(card.value)) {
      return sum + Number(card.value);
    }
    if (card.value === 'wild' || card.value === 'wild4') {
      return sum + 50;
    }
    return sum + 20;
  }, 0);
}
