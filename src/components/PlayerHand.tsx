import React, { useCallback, useEffect, useRef, useState } from 'react';
import { canPlayCard } from '../engine/rules';
import type { Card, GameState, Player } from '../types/game';
import { UnoCard } from './UnoCard';
import './PlayerHand.css';

interface PlayerHandProps {
  player: Player;
  state: GameState;
  isMyTurn: boolean;
  colorblindMode?: boolean;
  onPlayCard: (card: Card) => void;
  onCallUno: () => void;
  onPassTurn: () => void;
}

function cardAriaLabel(card: Card): string {
  const colorMap: Record<string, string> = {
    red: 'Rojo',
    blue: 'Azul',
    green: 'Verde',
    yellow: 'Amarillo',
    wild: 'Comodín',
  };
  return `${card.value} ${colorMap[card.color] ?? card.color}`;
}

export const PlayerHand: React.FC<PlayerHandProps> = ({
  player,
  state,
  isMyTurn,
  colorblindMode = false,
  onPlayCard,
  onCallUno,
  onPassTurn,
}) => {
  const count = player.hand.length;
  const isScrollable = count > 9;
  const overlapPx =
    count <= 5 ? -10 : count <= 7 ? -18 : count <= 9 ? -26 : -22;

  const canHitUno = player.hand.length <= 2 && !player.calledUno;
  const canPass = isMyTurn && Boolean(state.drawnPlayableCardId);

  const railRef = useRef<HTMLDivElement | null>(null);
  const [fadeLeft, setFadeLeft] = useState(false);
  const [fadeRight, setFadeRight] = useState(false);

  // Track newly added card IDs for deal-in animation
  const prevIdsRef = useRef<Set<string> | null>(null);
  const prevTurnRef = useRef<number>(state.turnId);
  const prevPlayerIdRef = useRef<string>(player.id);
  const [newCardIds, setNewCardIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const isReset =
      prevPlayerIdRef.current !== player.id ||
      (state.turnId <= 1 && prevTurnRef.current > 1);

    prevPlayerIdRef.current = player.id;
    prevTurnRef.current = state.turnId;

    const currentIds = new Set(player.hand.map((c) => c.id));
    if (prevIdsRef.current === null || isReset) {
      prevIdsRef.current = currentIds;
      setNewCardIds(new Set());
      return;
    }

    const added = new Set<string>();
    for (const c of player.hand) {
      if (!prevIdsRef.current.has(c.id)) {
        added.add(c.id);
      }
    }
    prevIdsRef.current = currentIds;

    if (added.size > 0) {
      setNewCardIds(added);
      const timer = window.setTimeout(() => setNewCardIds(new Set()), 520);
      return () => window.clearTimeout(timer);
    }
  }, [player.hand, player.id, state.turnId]);

  const updateScrollFades = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) {
      setFadeLeft(false);
      setFadeRight(false);
      return;
    }
    setFadeLeft(el.scrollLeft > 8);
    setFadeRight(el.scrollLeft < maxScroll - 8);
  }, []);

  useEffect(() => {
    updateScrollFades();
    const el = railRef.current;
    if (!el) return;

    const ro = new ResizeObserver(updateScrollFades);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateScrollFades, count]);

  let newSequenceIdx = 0;

  return (
    <section className="hand-dock" aria-label={`Mano de ${player.name}`}>
      <div className="hand-dock__bar">
        <div className="hand-dock__status">
          <span
            className={`hand-dock__turn-pill ${isMyTurn ? 'hand-dock__turn-pill--my-turn' : ''}`}
          >
            {isMyTurn
              ? state.pendingDraw > 0
                ? `¡Responde +${state.pendingDraw} o roba!`
                : state.drawnPlayableCardId
                  ? 'Carta robada jugable'
                  : `Tu turno · ${player.name}`
              : `Turno de ${state.players[state.currentPlayerIndex].name}`}
          </span>
        </div>

        <div className="hand-dock__actions">
          {canPass && (
            <button
              type="button"
              className="hand-dock__pass-btn"
              onClick={onPassTurn}
            >
              Pasar turno
            </button>
          )}
          <button
            type="button"
            className={`hand-dock__uno-btn ${canHitUno ? 'hand-dock__uno-btn--pulse' : ''}`}
            disabled={!canHitUno}
            onClick={onCallUno}
          >
            {player.calledUno ? '¡UNO ✓!' : '¡UNO!'}
          </button>
        </div>
      </div>

      <div
        className={[
          'hand-rail-wrap',
          fadeLeft ? 'hand-rail-wrap--fade-left' : '',
          fadeRight ? 'hand-rail-wrap--fade-right' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div
          ref={railRef}
          onScroll={updateScrollFades}
          className={`hand-rail ${isScrollable ? 'hand-rail--scrollable' : ''}`}
          style={{ '--hand-overlap': `${overlapPx}px` } as React.CSSProperties}
        >
          {player.hand.map((card, index) => {
            const playable = isMyTurn && canPlayCard(card, state);
            const dimmed = isMyTurn && !playable;
            const highlighted = state.drawnPlayableCardId === card.id;
            const isNew = newCardIds.has(card.id);
            const dealDelayMs = isNew ? Math.min(newSequenceIdx++ * 55, 280) : 0;

            const normalized = !isScrollable && count > 1 ? index - (count - 1) / 2 : 0;
            const fanTilt = normalized * 2.2;
            const arcY = !isScrollable && count > 1 ? Math.min(22, normalized * normalized * 1.9) : 0;

            return (
              <div
                key={card.id}
                className={[
                  'hand-rail__item',
                  playable ? 'hand-rail__item--playable' : '',
                  isNew ? 'hand-rail__item--new' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={
                  {
                    zIndex: index + 1,
                    transform: `translateY(${arcY}px) rotate(${fanTilt}deg)`,
                    '--deal-delay': `${dealDelayMs}ms`,
                  } as React.CSSProperties
                }
              >
                <UnoCard
                  card={card}
                  size="md"
                  playable={playable}
                  dimmed={dimmed}
                  highlighted={highlighted}
                  colorblindMode={colorblindMode}
                  chaosZero={state.rules.zeroSwapHands && card.value === '0'}
                  stackThreat={
                    playable &&
                    state.pendingDraw > 0 &&
                    (card.value === 'draw2' || card.value === 'wild4')
                  }
                  onClick={playable ? () => onPlayCard(card) : undefined}
                  ariaLabel={cardAriaLabel(card)}
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
