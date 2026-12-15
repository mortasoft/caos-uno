import type { Card, CardColor, CardValue } from '../types/game';

const COLORS: CardColor[] = ['red', 'blue', 'green', 'yellow'];
const NUMBER_VALUES: CardValue[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const ACTION_VALUES: CardValue[] = ['skip', 'reverse', 'draw2'];

function deterministicAngle(index: number): number {
  const raw = ((index * 37) % 21) - 10;
  return raw;
}

/**
 * Creates a standard 108-card Uno deck:
 * - Per color (4): one '0', two each of '1'-'9', two each of 'skip', 'reverse', 'draw2' (25 * 4 = 100)
 * - Wilds: four 'wild', four 'wild4' (8)
 */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  let seq = 0;

  for (const color of COLORS) {
    deck.push({
      id: `${color}-0-${seq}`,
      color,
      value: '0',
      angle: deterministicAngle(seq++),
    });

    for (const val of NUMBER_VALUES) {
      for (let copy = 0; copy < 2; copy++) {
        deck.push({
          id: `${color}-${val}-${copy}-${seq}`,
          color,
          value: val,
          angle: deterministicAngle(seq++),
        });
      }
    }

    for (const val of ACTION_VALUES) {
      for (let copy = 0; copy < 2; copy++) {
        deck.push({
          id: `${color}-${val}-${copy}-${seq}`,
          color,
          value: val,
          angle: deterministicAngle(seq++),
        });
      }
    }
  }

  for (let copy = 0; copy < 4; copy++) {
    deck.push({
      id: `wild-${copy}-${seq}`,
      color: 'wild',
      value: 'wild',
      angle: deterministicAngle(seq++),
    });
  }

  for (let copy = 0; copy < 4; copy++) {
    deck.push({
      id: `wild4-${copy}-${seq}`,
      color: 'wild',
      value: 'wild4',
      angle: deterministicAngle(seq++),
    });
  }

  return deck;
}

/**
 * Fisher-Yates shuffle returning a new array.
 */
export function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export interface DrawResult {
  drawn: Card[];
  drawPile: Card[];
  discardPile: Card[];
}

/**
 * Draws up to `count` cards from `drawPile`. If `drawPile` runs out mid-draw,
 * keeps the top card of `discardPile`, shuffles the rest into `drawPile`, and continues.
 * Safely terminates with fewer cards if both piles are depleted.
 */
export function drawCards(
  drawPile: readonly Card[],
  discardPile: readonly Card[],
  count: number,
): DrawResult {
  let nextDraw = [...drawPile];
  let nextDiscard = [...discardPile];
  const drawn: Card[] = [];

  for (let i = 0; i < count; i++) {
    if (nextDraw.length === 0) {
      if (nextDiscard.length <= 1) {
        break;
      }
      const topCard = nextDiscard[nextDiscard.length - 1];
      const recycled = nextDiscard.slice(0, -1);
      nextDraw = shuffle(recycled);
      nextDiscard = [topCard];
    }

    const card = nextDraw.pop();
    if (!card) {
      break;
    }
    drawn.push(card);
  }

  return {
    drawn,
    drawPile: nextDraw,
    discardPile: nextDiscard,
  };
}
