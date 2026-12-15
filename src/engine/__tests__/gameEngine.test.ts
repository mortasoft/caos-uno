import { describe, expect, it } from 'vitest';
import { createDeck } from '../deck';
import {
  callUno,
  catchUnoFailure,
  createGame,
  drawAction,
  handleSpeedTimeout,
  playCard,
} from '../gameEngine';
import { canPlayCard, isNumberCard } from '../rules';
import type { Card, GameState, LobbyConfig } from '../../types/game';

function baseConfig(overrides?: Partial<LobbyConfig>): LobbyConfig {
  return {
    mode: 'ai',
    playerCount: 3,
    playerNames: ['Ana', 'Beto', 'Cora', 'Dani'],
    aiDifficulty: 'normal',
    rules: {
      stackDraw: true,
      drawUntilPlayable: true,
      zeroSwapHands: true,
      speedMode: false,
    },
    ...overrides,
  };
}

function makeCard(
  id: string,
  color: Card['color'],
  value: Card['value'],
): Card {
  return { id, color, value, angle: 0 };
}

describe('Deck & Initial Game State', () => {
  it('creates an exact 108-card Uno deck with unique IDs', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(108);
    const ids = new Set(deck.map((c) => c.id));
    expect(ids.size).toBe(108);
  });

  it('deals 7 cards per player and starts with a numeric card', () => {
    const state = createGame(baseConfig({ playerCount: 4 }));
    expect(state.players).toHaveLength(4);
    for (const p of state.players) {
      expect(p.hand).toHaveLength(7);
    }
    expect(state.discardPile).toHaveLength(1);
    expect(isNumberCard(state.discardPile[0])).toBe(true);
  });
});

describe('Chaos Rule: Stack +2 / +4', () => {
  it('chains +2 -> +2 -> +4 and forces penalty draw when stackDraw is ON', () => {
    let state = createGame(baseConfig({ playerCount: 3 }));
    const p1Draw2 = makeCard('p1-d2', 'red', 'draw2');
    const p1Extra = makeCard('p1-extra', 'red', '5');
    const p2Draw2 = makeCard('p2-d2', 'blue', 'draw2');
    const p2Num = makeCard('p2-num', 'red', '7');
    const p3Wild4 = makeCard('p3-w4', 'wild', 'wild4');
    const p3Extra = makeCard('p3-extra', 'green', '3');

    state = {
      ...state,
      currentPlayerIndex: 0,
      activeColor: 'red',
      discardPile: [makeCard('top', 'red', '1')],
      players: [
        { ...state.players[0], hand: [p1Draw2, p1Extra] },
        { ...state.players[1], hand: [p2Draw2, p2Num] },
        { ...state.players[2], hand: [p3Wild4, p3Extra] },
      ],
    };

    state = playCard(state, state.players[0].id, p1Draw2.id);
    expect(state.pendingDraw).toBe(2);
    expect(state.pendingDrawSource).toBe('draw2');
    expect(canPlayCard(p2Num, state)).toBe(false);
    expect(canPlayCard(p2Draw2, state)).toBe(true);

    state = playCard(state, state.players[1].id, p2Draw2.id);
    expect(state.pendingDraw).toBe(4);

    state = playCard(state, state.players[2].id, p3Wild4.id, 'green');
    expect(state.pendingDraw).toBe(8);
    expect(state.pendingDrawSource).toBe('wild4');

    // Player 0 has no wild4; must draw 8
    const handBefore = state.players[0].hand.length;
    state = drawAction(state, state.players[0].id);
    expect(state.players[0].hand).toHaveLength(handBefore + 8);
    expect(state.pendingDraw).toBe(0);
    expect(state.pendingDrawSource).toBeNull();
  });

  it('rejects +2 on top of +4 when stacking', () => {
    let state = createGame(baseConfig({ playerCount: 2 }));
    const d2 = makeCard('d2', 'red', 'draw2');
    state = {
      ...state,
      pendingDraw: 4,
      pendingDrawSource: 'wild4',
      discardPile: [makeCard('w4', 'wild', 'wild4')],
    };
    expect(canPlayCard(d2, state)).toBe(false);
  });

  it('applies immediate +2 and skips next player when stackDraw is OFF', () => {
    let state = createGame(
      baseConfig({
        playerCount: 3,
        rules: {
          stackDraw: false,
          drawUntilPlayable: false,
          zeroSwapHands: false,
          speedMode: false,
        },
      }),
    );
    const p1Draw2 = makeCard('p1-d2', 'red', 'draw2');
    const p1Extra = makeCard('p1-x', 'red', '9');
    state = {
      ...state,
      currentPlayerIndex: 0,
      activeColor: 'red',
      discardPile: [makeCard('top', 'red', '2')],
      players: [
        { ...state.players[0], hand: [p1Draw2, p1Extra] },
        { ...state.players[1], hand: [makeCard('p2-1', 'blue', '1')] },
        { ...state.players[2], hand: [makeCard('p3-1', 'green', '4')] },
      ],
    };

    state = playCard(state, state.players[0].id, p1Draw2.id);
    expect(state.pendingDraw).toBe(0);
    expect(state.players[1].hand).toHaveLength(3);
    expect(state.currentPlayerIndex).toBe(2);
  });
});

describe('Chaos Rule: Draw Until Playable', () => {
  it('draws multiple cards until a playable card is found', () => {
    let state = createGame(
      baseConfig({
        playerCount: 2,
        rules: {
          stackDraw: false,
          drawUntilPlayable: true,
          zeroSwapHands: false,
          speedMode: false,
        },
      }),
    );

    const playable = makeCard('match', 'red', '5');
    const miss1 = makeCard('m1', 'blue', '8');
    const miss2 = makeCard('m2', 'green', '9');

    state = {
      ...state,
      currentPlayerIndex: 0,
      activeColor: 'red',
      discardPile: [makeCard('top', 'red', '1')],
      // drawCards pops from the end of drawPile
      drawPile: [playable, miss2, miss1],
      players: [
        { ...state.players[0], hand: [makeCard('h0', 'yellow', '3')] },
        { ...state.players[1], hand: [makeCard('h1', 'yellow', '4')] },
      ],
    };

    state = drawAction(state, state.players[0].id);
    expect(state.players[0].hand).toHaveLength(4);
    expect(state.drawnPlayableCardId).toBe('match');
    expect(state.currentPlayerIndex).toBe(0);
  });

  it('terminates safely if draw and discard piles are completely exhausted', () => {
    let state = createGame(
      baseConfig({
        playerCount: 2,
        rules: {
          stackDraw: false,
          drawUntilPlayable: true,
          zeroSwapHands: false,
          speedMode: false,
        },
      }),
    );

    state = {
      ...state,
      currentPlayerIndex: 0,
      activeColor: 'red',
      discardPile: [makeCard('top', 'red', '1')],
      drawPile: [makeCard('only-miss', 'blue', '9')],
      players: [
        { ...state.players[0], hand: [makeCard('h0', 'yellow', '3')] },
        { ...state.players[1], hand: [makeCard('h1', 'yellow', '4')] },
      ],
    };

    state = drawAction(state, state.players[0].id);
    expect(state.players[0].hand).toHaveLength(2);
    expect(state.currentPlayerIndex).toBe(1);
  });
});

describe('Chaos Rule: 0 Swaps Hands', () => {
  it('rotates hands clockwise and counter-clockwise across 3 players', () => {
    let state = createGame(baseConfig({ playerCount: 3 }));
    const p0Zero = makeCard('p0-0', 'red', '0');
    const p0Keep = makeCard('p0-k', 'blue', '4');
    const p1Card = makeCard('p1-c', 'green', '7');
    const p2Card = makeCard('p2-c', 'yellow', '8');

    state = {
      ...state,
      currentPlayerIndex: 0,
      direction: 1,
      activeColor: 'red',
      discardPile: [makeCard('top', 'red', '2')],
      players: [
        { ...state.players[0], hand: [p0Zero, p0Keep] },
        { ...state.players[1], hand: [p1Card] },
        { ...state.players[2], hand: [p2Card] },
      ],
    };

    // Clockwise: P0->P1, P1->P2, P2->P0
    state = playCard(state, state.players[0].id, p0Zero.id);
    expect(state.players[0].hand.map((c) => c.id)).toEqual(['p2-c']);
    expect(state.players[1].hand.map((c) => c.id)).toEqual(['p0-k']);
    expect(state.players[2].hand.map((c) => c.id)).toEqual(['p1-c']);

    // Now test counter-clockwise (-1) when P1 plays 0
    const p1Zero = makeCard('p1-0', 'blue', '0');
    state = {
      ...state,
      currentPlayerIndex: 1,
      direction: -1,
      activeColor: 'blue',
      discardPile: [makeCard('top2', 'blue', '5')],
      players: [
        { ...state.players[0], hand: [makeCard('a', 'red', '1')] },
        { ...state.players[1], hand: [p1Zero, makeCard('b', 'green', '2')] },
        { ...state.players[2], hand: [makeCard('c', 'yellow', '3')] },
      ],
    };

    state = playCard(state, state.players[1].id, p1Zero.id);
    // Counter-clockwise: P1->P0, P0->P2, P2->P1
    expect(state.players[0].hand.map((c) => c.id)).toEqual(['b']);
    expect(state.players[1].hand.map((c) => c.id)).toEqual(['c']);
    expect(state.players[2].hand.map((c) => c.id)).toEqual(['a']);
  });

  it('wins immediately if 0 is played as the last card without rotating', () => {
    let state = createGame(baseConfig({ playerCount: 2 }));
    const lastZero = makeCard('last-0', 'red', '0');
    state = {
      ...state,
      currentPlayerIndex: 0,
      activeColor: 'red',
      discardPile: [makeCard('top', 'red', '5')],
      players: [
        { ...state.players[0], hand: [lastZero] },
        { ...state.players[1], hand: [makeCard('p1-a', 'blue', '9')] },
      ],
    };

    state = playCard(state, state.players[0].id, lastZero.id);
    expect(state.phase).toBe('finished');
    expect(state.winnerId).toBe(state.players[0].id);
    expect(state.players[0].hand).toHaveLength(0);
  });
});

describe('Speed Mode, 2-Player Reverse & UNO Calls', () => {
  it('draws 1 penalty card on speed timeout, or pendingDraw if stack active', () => {
    let state = createGame(
      baseConfig({
        playerCount: 2,
        rules: {
          stackDraw: true,
          drawUntilPlayable: false,
          zeroSwapHands: false,
          speedMode: true,
        },
      }),
    );

    const before = state.players[0].hand.length;
    state = handleSpeedTimeout(state);
    expect(state.players[0].hand).toHaveLength(before + 1);
    expect(state.currentPlayerIndex).toBe(1);

    // Timeout during active +4 stack
    state = { ...state, pendingDraw: 4, pendingDrawSource: 'wild4' };
    const beforeStack = state.players[1].hand.length;
    state = handleSpeedTimeout(state);
    expect(state.players[1].hand).toHaveLength(beforeStack + 4);
    expect(state.pendingDraw).toBe(0);
  });

  it('treats reverse as skip in 2-player games', () => {
    let state: GameState = createGame(baseConfig({ playerCount: 2 }));
    const rev = makeCard('rev', 'green', 'reverse');
    state = {
      ...state,
      currentPlayerIndex: 0,
      activeColor: 'green',
      discardPile: [makeCard('top', 'green', '4')],
      players: [
        { ...state.players[0], hand: [rev, makeCard('k', 'red', '1')] },
        { ...state.players[1], hand: [makeCard('o', 'blue', '2')] },
      ],
    };

    state = playCard(state, state.players[0].id, rev.id);
    expect(state.currentPlayerIndex).toBe(0);
  });

  it('allows calling UNO and catching players who forget UNO (+2)', () => {
    let state = createGame(baseConfig({ playerCount: 2 }));
    state = {
      ...state,
      players: [
        { ...state.players[0], hand: [makeCard('a', 'red', '1')], calledUno: false },
        { ...state.players[1], hand: [makeCard('b', 'blue', '2')], calledUno: false },
      ],
    };

    // Player 1 catches Player 0
    state = catchUnoFailure(state, state.players[0].id, state.players[1].id);
    expect(state.players[0].hand).toHaveLength(3);

    // Player 1 calls UNO when at 1 card
    state = callUno(state, state.players[1].id);
    expect(state.players[1].calledUno).toBe(true);

    // Catching someone who called UNO does nothing
    state = catchUnoFailure(state, state.players[1].id, state.players[0].id);
    expect(state.players[1].hand).toHaveLength(1);
  });
});
