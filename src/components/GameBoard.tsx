import React from 'react';
import {
  HelpCircle,
  Home,
  Layers,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { canPlayCard } from '../engine/rules';
import type { Card, CardColor, GameState, Player } from '../types/game';
import { PlayerHand } from './PlayerHand';
import { UnoCard } from './UnoCard';
import './GameBoard.css';

interface GameBoardProps {
  state: GameState;
  viewerPlayerId?: string | null;
  isOnline?: boolean;
  roomCode?: string;
  timeLeftMs: number;
  maxTurnMs: number;
  muted: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenRules: () => void;
  onBackToLobby: () => void;
  onPlayCard: (card: Card) => void;
  onDraw: () => void;
  onPassTurn: () => void;
  onCallUno: (playerId: string) => void;
  onCatchUno: (targetPlayerId: string, catcherId: string) => void;
}

const COLOR_LABELS: Record<CardColor, string> = {
  red: 'Rojo',
  blue: 'Azul',
  green: 'Verde',
  yellow: 'Amarillo',
};

export const GameBoard: React.FC<GameBoardProps> = ({
  state,
  viewerPlayerId = null,
  isOnline = false,
  roomCode,
  timeLeftMs,
  maxTurnMs,
  muted,
  onToggleMute,
  onTogglePause,
  onOpenRules,
  onBackToLobby,
  onPlayCard,
  onDraw,
  onPassTurn,
  onCallUno,
  onCatchUno,
}) => {
  const currentPlayer = state.players[state.currentPlayerIndex];

  const viewerIdx = viewerPlayerId
    ? state.players.findIndex((p) => p.id === viewerPlayerId)
    : 0;
  const bottomPlayerIndex = viewerIdx >= 0 ? viewerIdx : 0;
  const bottomPlayer = state.players[bottomPlayerIndex];
  const isBottomTurn =
    state.currentPlayerIndex === bottomPlayerIndex &&
    state.phase === 'playing' &&
    !state.paused;

  // Ordered opponents clockwise starting after bottomPlayerIndex
  const opponents: { player: Player; index: number }[] = [];
  for (let offset = 1; offset < state.players.length; offset++) {
    const idx = (bottomPlayerIndex + offset) % state.players.length;
    opponents.push({ player: state.players[idx], index: idx });
  }

  const getDesktopSeatClass = (oppPosition: number, totalOpponents: number) => {
    if (totalOpponents === 1) return 'seat-desktop--top';
    if (totalOpponents === 2) {
      return oppPosition === 0 ? 'seat-desktop--left' : 'seat-desktop--right';
    }
    if (oppPosition === 0) return 'seat-desktop--left';
    if (oppPosition === 1) return 'seat-desktop--top';
    return 'seat-desktop--right';
  };

  const hasPlayableInHand = bottomPlayer.hand.some((c) =>
    canPlayCard(c, state),
  );
  const shouldPulseDraw =
    isBottomTurn && !hasPlayableInHand && !state.drawnPlayableCardId;

  const visibleDiscards = state.discardPile.slice(-4);
  const timerPct = Math.max(0, Math.min(100, (timeLeftMs / maxTurnMs) * 100));
  const timerColor =
    timerPct > 50 ? '#10b981' : timerPct > 28 ? '#f59e0b' : '#ef4444';

  return (
    <div className="game-shell tabletop-bg">
      <div className={`game-aura game-aura--${state.activeColor}`} />

      {/* Top HUD */}
      <header className="game-hud">
        <div className="game-hud__group">
          <button
            type="button"
            className="hud-btn"
            onClick={onBackToLobby}
            aria-label="Volver al lobby"
          >
            <Home size={16} />
            <span className="sr-only">Lobby</span>
          </button>

          <div className="hud-rule-chips" aria-label="Reglas activas">
            {roomCode && (
              <span className="hud-rule-chip" title="Código de sala">
                Sala {roomCode}
              </span>
            )}
            {state.rules.stackDraw && (
              <span className="hud-rule-chip" title="Acumular +2 / +4">
                <Layers size={12} /> +2/+4
              </span>
            )}
            {state.rules.drawUntilPlayable && (
              <span className="hud-rule-chip" title="Robar hasta poder jugar">
                <Repeat size={12} /> Robar∞
              </span>
            )}
            {state.rules.zeroSwapHands && (
              <span className="hud-rule-chip" title="Cambio de mano con el 0">
                <RefreshCw size={12} /> 0⇄
              </span>
            )}
            {state.rules.speedMode && (
              <span className="hud-rule-chip" title="Modo Velocidad 7s">
                <Timer size={12} /> 7s
              </span>
            )}
          </div>
        </div>

        <div className="game-hud__group">
          {!isOnline && (
            <button
              type="button"
              className="hud-btn"
              onClick={onTogglePause}
              aria-label={state.paused ? 'Reanudar partida' : 'Pausar partida'}
            >
              {state.paused ? <Play size={16} /> : <Pause size={16} />}
            </button>
          )}
          <button
            type="button"
            className="hud-btn"
            onClick={onOpenRules}
            aria-label="Ver reglas"
          >
            <HelpCircle size={16} />
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={onToggleMute}
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      </header>

      {/* Non-blocking Chaos Event Banner */}
      {state.lastEvent && (
        <div key={state.lastEvent.id} className="event-banner" role="status">
          {state.lastEvent.message}
        </div>
      )}

      {/* Mobile Opponents Strip */}
      <div className="opponents-strip">
        {opponents.map(({ player, index }) => {
          const isTurn = index === state.currentPlayerIndex;
          const canCatch = player.hand.length === 1 && !player.calledUno;
          return (
            <div
              key={player.id}
              className={`opponent-pill ${isTurn ? 'opponent-pill--active' : ''}`}
            >
              <div className="opponent-pill__meta">
                <span aria-hidden="true">{player.avatar}</span>
                <span className="opponent-pill__name">{player.name}</span>
              </div>
              {canCatch ? (
                <button
                  type="button"
                  className="catch-btn"
                  onClick={() => onCatchUno(player.id, bottomPlayer.id)}
                >
                  ¡Atrapar!
                </button>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {player.calledUno && player.hand.length === 1 && (
                    <span className="uno-badge-mini">UNO</span>
                  )}
                  <span className="opponent-pill__count">
                    {player.hand.length}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Tabletop Stage */}
      <main className="table-stage">
        {opponents.map(({ player, index }, pos) => {
          const isTurn = index === state.currentPlayerIndex;
          const canCatch = player.hand.length === 1 && !player.calledUno;
          const previewCount = Math.min(player.hand.length, 5);
          return (
            <div
              key={player.id}
              className={`seat-desktop ${getDesktopSeatClass(pos, opponents.length)}`}
            >
              <div
                className={`seat-card ${isTurn ? 'seat-card--active' : ''}`}
              >
                <span aria-hidden="true">{player.avatar}</span>
                <strong style={{ fontSize: '0.86rem' }}>{player.name}</strong>
                <span className="opponent-pill__count">
                  {player.hand.length}
                </span>
                {player.calledUno && player.hand.length === 1 && (
                  <span className="uno-badge-mini">UNO</span>
                )}
              </div>

              {canCatch ? (
                <button
                  type="button"
                  className="catch-btn"
                  onClick={() => onCatchUno(player.id, bottomPlayer.id)}
                >
                  ¡Atrapar sin UNO! (+2)
                </button>
              ) : (
                <div className="seat-fan" aria-hidden="true">
                  {Array.from({ length: previewCount }).map((_, i) => (
                    <UnoCard key={i} faceDown size="xs" />
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Center Arena */}
        <div className="center-arena">
          <div
            className={`orbit-ring orbit-ring--${state.activeColor} ${
              state.direction === -1 ? 'orbit-ring--reverse' : ''
            }`}
            aria-hidden="true"
          />

          <div className="piles-row">
            <button
              type="button"
              className={`draw-pile-btn ${shouldPulseDraw ? 'draw-pile-btn--pulse' : ''}`}
              onClick={onDraw}
              disabled={!isBottomTurn || Boolean(state.drawnPlayableCardId)}
              aria-label={`Robar carta del mazo (${state.drawPile.length} restantes)`}
            >
              <UnoCard faceDown size="md" />
              <span className="draw-pile__count">{state.drawPile.length}</span>
            </button>

            <div className="discard-pile" aria-label="Pila de descarte">
              {visibleDiscards.map((card, i) => (
                <div
                  key={card.id}
                  className="discard-pile__card"
                  style={{
                    zIndex: i + 1,
                    transform: `rotate(${card.angle}deg)`,
                  }}
                >
                  <UnoCard card={card} size="md" />
                </div>
              ))}
            </div>
          </div>

          <div className="active-color-pill">
            <span
              className={`active-color-dot active-color-dot--${state.activeColor}`}
            />
            <span>
              Color: {COLOR_LABELS[state.activeColor]} ·{' '}
              {state.direction === 1 ? 'Horario ↻' : 'Antihorario ↺'}
            </span>
          </div>

          {state.pendingDraw > 0 && (
            <button
              type="button"
              className="stack-penalty-pill"
              onClick={isBottomTurn ? onDraw : undefined}
              disabled={!isBottomTurn}
            >
              <span>Acumulado: +{state.pendingDraw}</span>
              {isBottomTurn && <span>· Toca para robar</span>}
            </button>
          )}

          {state.rules.speedMode && (
            <div className="speed-bar" aria-label="Tiempo restante de turno">
              <div className="speed-bar__top">
                <span>
                  {state.paused
                    ? 'PAUSADO'
                    : `Reloj · ${currentPlayer.name}`}
                </span>
                <span>{(timeLeftMs / 1000).toFixed(1)}s</span>
              </div>
              <div className="speed-bar__track">
                <div
                  className="speed-bar__fill"
                  style={{
                    width: `${timerPct}%`,
                    backgroundColor: timerColor,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Player Hand */}
      <PlayerHand
        player={bottomPlayer}
        state={state}
        isMyTurn={isBottomTurn}
        onPlayCard={onPlayCard}
        onCallUno={() => onCallUno(bottomPlayer.id)}
        onPassTurn={onPassTurn}
      />
    </div>
  );
};
