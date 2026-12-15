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

const CONFETTI_COLORS = ['#e63946', '#2563eb', '#0ea567', '#eab308', '#ff6b35'];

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
        {Array.from({ length: 24 }).map((_, i) => (
          <span
            key={i}
            className="victory-confetti__piece"
            style={{
              left: `${(i * 4.3) % 100}%`,
              backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              animationDelay: `${(i * 0.14) % 2.2}s`,
              animationDuration: `${2.2 + (i % 4) * 0.45}s`,
            }}
          />
        ))}
      </div>

      <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Fin de partida">
        <div className="modal-card">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
            <Trophy size={40} color="#eab308" />
          </div>
          <h2 className="modal-card__title">¡{winner.name} gana!</h2>
          <p className="modal-card__subtitle">
            {winner.avatar} Se quedó sin cartas y dominó la mesa caótica.
          </p>

          <div className="victory-standings">
            {sorted.map((p) => {
              const pts = calculateHandPoints(p.hand);
              const isWin = p.id === winner.id;
              return (
                <div
                  key={p.id}
                  className={`victory-row ${isWin ? 'victory-row--winner' : ''}`}
                >
                  <span>
                    {p.avatar} <strong>{p.name}</strong>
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
            <div className="victory-stat">
              <span className="victory-stat__val">{state.stats.turnsPlayed}</span>
              <span className="victory-stat__lbl">Turnos</span>
            </div>
            <div className="victory-stat">
              <span className="victory-stat__val">+{state.stats.maxStackChain}</span>
              <span className="victory-stat__lbl">Acumulación máx.</span>
            </div>
            <div className="victory-stat">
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
