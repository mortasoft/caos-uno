import type { AIDifficulty, Card, CardColor, GameState } from '../types/game';
import { getNextPlayerIndex, getPlayableCards } from './rules';

export type BotDecision =
  | { type: 'play'; cardId: string; chosenColor?: CardColor }
  | { type: 'draw' }
  | { type: 'pass' };

const COLORS: CardColor[] = ['red', 'blue', 'green', 'yellow'];

function pickBestColor(hand: readonly Card[], excludeCardId?: string): CardColor {
  const counts: Record<CardColor, number> = {
    red: 0,
    blue: 0,
    green: 0,
    yellow: 0,
  };

  for (const card of hand) {
    if (card.id === excludeCardId || card.color === 'wild') continue;
    counts[card.color] += 1;
  }

  let bestColor: CardColor = COLORS[Math.floor(Math.random() * COLORS.length)];
  let bestCount = -1;
  for (const color of COLORS) {
    if (counts[color] > bestCount) {
      bestCount = counts[color];
      bestColor = color;
    }
  }
  return bestColor;
}

export function chooseBotAction(state: GameState): BotDecision {
  const bot = state.players[state.currentPlayerIndex];
  const playable = getPlayableCards(bot.hand, state);

  if (playable.length === 0) {
    if (state.drawnPlayableCardId) {
      return { type: 'pass' };
    }
    return { type: 'draw' };
  }

  // If stacking is active, prefer +2 over +4 to save wild4
  if (state.pendingDraw > 0) {
    const draw2 = playable.find((c) => c.value === 'draw2');
    const chosen = draw2 ?? playable[0];
    return {
      type: 'play',
      cardId: chosen.id,
      chosenColor:
        chosen.color === 'wild' ? pickBestColor(bot.hand, chosen.id) : undefined,
    };
  }

  // Chaotic heuristic: attack low-card opponents or swap big hands with 0
  if (state.aiDifficulty === 'chaotic') {
    const nextIdx = getNextPlayerIndex(
      state.currentPlayerIndex,
      state.direction,
      state.players.length,
      1,
    );
    const prevIdx = getNextPlayerIndex(
      state.currentPlayerIndex,
      state.direction,
      state.players.length,
      -1,
    );
    const nextPlayer = state.players[nextIdx];
    const prevPlayer = state.players[prevIdx];

    if (state.rules.zeroSwapHands) {
      const zeroCard = playable.find((c) => c.value === '0');
      const incomingHandSize =
        state.direction === 1 ? prevPlayer.hand.length : nextPlayer.hand.length;
      if (zeroCard && bot.hand.length - 1 > incomingHandSize) {
        return { type: 'play', cardId: zeroCard.id };
      }
    }

    if (nextPlayer.hand.length <= 2) {
      const attack =
        playable.find((c) => c.value === 'wild4') ??
        playable.find((c) => c.value === 'draw2') ??
        playable.find((c) => c.value === 'skip') ??
        playable.find((c) => c.value === 'reverse');
      if (attack) {
        return {
          type: 'play',
          cardId: attack.id,
          chosenColor:
            attack.color === 'wild'
              ? pickBestColor(bot.hand, attack.id)
              : undefined,
        };
      }
    }
  }

  // Prefer colored cards over wilds to keep flexibility
  const nonWild = playable.filter((c) => c.color !== 'wild');
  const pool = nonWild.length > 0 ? nonWild : playable;
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  return {
    type: 'play',
    cardId: chosen.id,
    chosenColor:
      chosen.color === 'wild' ? pickBestColor(bot.hand, chosen.id) : undefined,
  };
}

export function shouldBotRememberUno(difficulty: AIDifficulty): boolean {
  const chance = difficulty === 'chaotic' ? 0.88 : 0.8;
  return Math.random() < chance;
}
