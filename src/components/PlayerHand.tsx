import React from 'react';
import { canPlayCard } from '../engine/rules';
import type { Card, GameState, Player } from '../types/game';
import { UnoCard } from './UnoCard';
import './PlayerHand.css';

interface PlayerHandProps {
  player: Player;
  state: GameState;
  isMyTurn: boolean;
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

      <div className="hand-rail-wrap">
        <div
          className={`hand-rail ${isScrollable ? 'hand-rail--scrollable' : ''}`}
          style={{ '--hand-overlap': `${overlapPx}px` } as React.CSSProperties}
        >
          {player.hand.map((card, index) => {
            const playable = isMyTurn && canPlayCard(card, state);
            const dimmed = isMyTurn && !playable;
            const highlighted = state.drawnPlayableCardId === card.id;
            const fanTilt =
              !isScrollable && count > 1
                ? (index - (count - 1) / 2) * 1.8
                : 0;

            return (
              <div
                key={card.id}
                className={`hand-rail__item ${playable ? 'hand-rail__item--playable' : ''}`}
                style={{
                  zIndex: index + 1,
                  transform: `rotate(${fanTilt}deg)`,
                }}
              >
                <UnoCard
                  card={card}
                  size="md"
                  playable={playable}
                  dimmed={dimmed}
                  highlighted={highlighted}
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
