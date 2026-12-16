import React from 'react';
import { Home, RotateCcw, Trophy } from 'lucide-react';
import { calculateHandPoints } from '../engine/rules';
import type { GameState } from '../types/game';
import './Modals.css';

interface VictoryModalProps {
  state: GameState;
  canRematch?: boolean;
  lobbyLabel?: string;
  onRematch: () => void;
  onBackToLobby: () => void;
}

const CONFETTI_COLORS = ['#e63946', '#2563eb', '#0ea567', '#eab308', '#ff6b35', '#a855f7'];
const CONFETTI_SHAPES = ['rect', 'circle', 'ribbon'] as const;
const RANK_BADGES = ['🥇', '🥈', '🥉'];

export const VictoryModal: React.FC<VictoryModalProps> = ({
  state,
  canRematch = true,
  lobbyLabel = 'Lobby',
  onRematch,
  onBackToLobby,
}) => {
  const winner = state.players.find((p) => p.id === state.winnerId) ?? state.players[0];

  const sorted = [...state.players].sort((a, b) => {
    if (a.id === winner.id) return -1;
    if (b.id === winner.id) return 1;
    return a.hand.length - b.hand.length;
  });

  return (
    <>
      <div className="victory-confetti" aria-hidden="true">
        {Array.from({ length: 42 }).map((_, i) => {
          const shape = CONFETTI_SHAPES[i % CONFETTI_SHAPES.length];
          const drift = ((i % 7) - 3) * 18;
          return (
            <span
              key={i}
              className={`victory-confetti__piece victory-confetti__piece--${shape}`}
              style={
                {
                  left: `${(i * 2.4 + (i % 3) * 1.1) % 100}%`,
                  backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                  animationDelay: `${(i * 0.11) % 2.4}s`,
                  animationDuration: `${2.1 + (i % 5) * 0.38}s`,
                  '--confetti-drift': `${drift}px`,
                } as React.CSSProperties
              }
            />
          );
        })}
      </div>

      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Fin de partida">
        <div className="modal-card">
          <div className="victory-trophy-wrap">
            <Trophy size={38} color="#fde047" />
          </div>
          <h2 className="modal-card__title">¡{winner.name} gana!</h2>
          <p className="modal-card__subtitle">
            {winner.avatar} Se quedó sin cartas y dominó la mesa caótica.
          </p>

          <div className="victory-standings">
            {sorted.map((p, rankIdx) => {
              const pts = calculateHandPoints(p.hand);
              const isWin = p.id === winner.id;
              const rankBadge = RANK_BADGES[rankIdx] ?? `#${rankIdx + 1}`;
              return (
                <div
                  key={p.id}
                  className={`victory-row ${isWin ? 'victory-row--winner' : ''}`}
                  style={{ animationDelay: `${rankIdx * 65}ms` }}
                >
                  <span className="victory-row__player">
                    <span className="victory-rank">{rankBadge}</span>
                    <span>{p.avatar}</span>
                    <strong>{p.name}</strong>
                  </span>
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    {isWin
                      ? 'Ganador'
                      : `${p.hand.length} ${p.hand.length === 1 ? 'carta' : 'cartas'} · ${pts} pts`}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="victory-stats">
            <div className="victory-stat" style={{ animationDelay: '180ms' }}>
              <span className="victory-stat__val">{state.stats.turnsPlayed}</span>
              <span className="victory-stat__lbl">Turnos</span>
            </div>
            <div className="victory-stat" style={{ animationDelay: '240ms' }}>
              <span className="victory-stat__val">+{state.stats.maxStackChain}</span>
              <span className="victory-stat__lbl">Acumulación máx.</span>
            </div>
            <div className="victory-stat" style={{ animationDelay: '300ms' }}>
              <span className="victory-stat__val">{state.stats.handSwaps}</span>
              <span className="victory-stat__lbl">Cambios de 0</span>
            </div>
          </div>

          <div className="victory-actions">
            <button
              type="button"
              className="victory-btn victory-btn--secondary"
              onClick={onBackToLobby}
            >
              <Home size={16} /> {lobbyLabel}
            </button>
            <button
              type="button"
              className="victory-btn victory-btn--primary"
              disabled={!canRematch}
              style={!canRematch ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
              onClick={onRematch}
            >
              <RotateCcw size={16} />{' '}
              {canRematch ? 'Revancha rápida' : 'Esperando anfitrión'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
