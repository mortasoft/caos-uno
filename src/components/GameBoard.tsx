import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  HelpCircle,
  Home,
  Layers,
  Palette,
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
import {
  COLORBLIND_SYMBOLS,
  TABLE_THEMES,
  type VisualPrefs,
} from '../utils/visualPrefs';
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
  visualPrefs: VisualPrefs;
  onChangeVisualPrefs: (next: VisualPrefs) => void;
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

type SeatDir = 'bottom' | 'top' | 'left' | 'right' | 'center';

const COLOR_LABELS: Record<CardColor, string> = {
  red: 'Rojo',
  blue: 'Azul',
  green: 'Verde',
  yellow: 'Amarillo',
};

function getSeatDirection(
  playerIndex: number,
  bottomPlayerIndex: number,
  totalPlayers: number,
): Exclude<SeatDir, 'center'> {
  if (playerIndex === bottomPlayerIndex) return 'bottom';
  const totalOpponents = totalPlayers - 1;
  const offset = (playerIndex - bottomPlayerIndex + totalPlayers) % totalPlayers;
  const oppPos = offset - 1;
  if (totalOpponents === 1) return 'top';
  if (totalOpponents === 2) {
    return oppPos === 0 ? 'left' : 'right';
  }
  if (oppPos === 0) return 'left';
  if (oppPos === 1) return 'top';
  return 'right';
}

interface AvatarMedallionProps {
  avatar: string;
  isTurn: boolean;
  showSpeedRing: boolean;
  timerPct: number;
  timerColor: string;
  size?: 'sm' | 'md';
}

const AvatarMedallion: React.FC<AvatarMedallionProps> = ({
  avatar,
  isTurn,
  showSpeedRing,
  timerPct,
  timerColor,
  size = 'md',
}) => {
  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - timerPct / 100);

  return (
    <span
      className={`avatar-medallion avatar-medallion--${size} ${
        isTurn ? 'avatar-medallion--active' : ''
      }`}
      aria-hidden="true"
    >
      {isTurn && showSpeedRing && (
        <svg className="avatar-medallion__ring" viewBox="0 0 40 40">
          <circle
            cx="20"
            cy="20"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="2.8"
          />
          <circle
            cx="20"
            cy="20"
            r={radius}
            fill="none"
            stroke={timerColor}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 20 20)"
          />
        </svg>
      )}
      <span className="avatar-medallion__emoji">{avatar}</span>
    </span>
  );
};

export const GameBoard: React.FC<GameBoardProps> = ({
  state,
  viewerPlayerId = null,
  isOnline = false,
  roomCode,
  timeLeftMs,
  maxTurnMs,
  muted,
  visualPrefs,
  onChangeVisualPrefs,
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
  const topDiscard = visibleDiscards[visibleDiscards.length - 1];
  const timerPct = Math.max(0, Math.min(100, (timeLeftMs / maxTurnMs) * 100));
  const timerColor =
    timerPct > 50 ? '#10b981' : timerPct > 28 ? '#f59e0b' : '#ef4444';

  const activeSeatDir = getSeatDirection(
    state.currentPlayerIndex,
    bottomPlayerIndex,
    state.players.length,
  );

  // Appearance popover state
  const [showAppearance, setShowAppearance] = useState(false);
  const appearanceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showAppearance) return;
    const onPointerDown = (e: PointerEvent) => {
      if (appearanceRef.current && !appearanceRef.current.contains(e.target as Node)) {
        setShowAppearance(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAppearance(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showAppearance]);

  // Track discard slam origin + draw recoil
  const prevTopDiscardIdRef = useRef<string | null>(topDiscard?.id ?? null);
  const prevActorIndexRef = useRef<number>(state.currentPlayerIndex);
  const [slamOrigin, setSlamOrigin] = useState<SeatDir>('center');

  if (topDiscard && prevTopDiscardIdRef.current !== topDiscard.id) {
    const origin = getSeatDirection(
      prevActorIndexRef.current,
      bottomPlayerIndex,
      state.players.length,
    );
    if (origin !== slamOrigin) {
      setSlamOrigin(origin);
    }
    prevTopDiscardIdRef.current = topDiscard.id;
  }
  useEffect(() => {
    prevActorIndexRef.current = state.currentPlayerIndex;
  }, [state.currentPlayerIndex]);

  const prevDrawCountRef = useRef<number>(state.drawPile.length);
  const [drawRecoil, setDrawRecoil] = useState(false);
  useEffect(() => {
    if (state.drawPile.length < prevDrawCountRef.current) {
      setDrawRecoil(true);
      const t = window.setTimeout(() => setDrawRecoil(false), 240);
      prevDrawCountRef.current = state.drawPile.length;
      return () => window.clearTimeout(t);
    }
    prevDrawCountRef.current = state.drawPile.length;
  }, [state.drawPile.length]);

  // Chaos FX trigger state (auto-clears after animation)
  const lastFxIdRef = useRef<number | null>(state.lastEvent?.id ?? null);
  const [shakeLevel, setShakeLevel] = useState<'none' | 'normal' | 'heavy'>('none');
  const [activeFx, setActiveFx] = useState<{
    id: number;
    type: 'reverse' | 'swap' | 'uno' | 'catch';
  } | null>(null);

  useEffect(() => {
    const ev = state.lastEvent;
    if (!ev || ev.id === lastFxIdRef.current) return;
    lastFxIdRef.current = ev.id;

    if (ev.type === 'stack') {
      setShakeLevel(state.pendingDraw >= 6 ? 'heavy' : 'normal');
      const t = window.setTimeout(() => setShakeLevel('none'), 420);
      return () => window.clearTimeout(t);
    }

    if (ev.type === 'reverse' || ev.type === 'swap' || ev.type === 'uno' || ev.type === 'catch') {
      setActiveFx({ id: ev.id, type: ev.type });
      const duration = ev.type === 'uno' || ev.type === 'catch' ? 1250 : 760;
      const t = window.setTimeout(() => setActiveFx(null), duration);
      return () => window.clearTimeout(t);
    }
  }, [state.lastEvent, state.pendingDraw]);

  const stackLayers =
    state.drawPile.length > 40
      ? 4
      : state.drawPile.length > 20
        ? 3
        : state.drawPile.length > 6
          ? 2
          : state.drawPile.length > 1
            ? 1
            : 0;

  const stackScale = Math.min(1.16, 1 + state.pendingDraw * 0.014);

  return (
    <div
      className={[
        'game-shell',
        'tabletop-bg',
        shakeLevel === 'normal' ? 'game-shell--shake' : '',
        shakeLevel === 'heavy' ? 'game-shell--shake-heavy' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className={`game-aura game-aura--${state.activeColor}`} />
      <div
        className={`turn-spotlight turn-spotlight--${activeSeatDir}`}
        aria-hidden="true"
      />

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
          <div className="hud-appearance-wrap" ref={appearanceRef}>
            <button
              type="button"
              className={`hud-btn ${showAppearance ? 'hud-btn--active' : ''}`}
              onClick={() => setShowAppearance((v) => !v)}
              aria-label="Apariencia de mesa"
              aria-expanded={showAppearance}
            >
              <Palette size={16} />
            </button>

            {showAppearance && (
              <div className="hud-appearance-popover" role="dialog" aria-label="Tema y accesibilidad">
                <span className="hud-popover__title">Tapete</span>
                <div className="hud-theme-list">
                  {TABLE_THEMES.map((theme) => {
                    const active = visualPrefs.tableTheme === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        className={`hud-theme-btn ${active ? 'hud-theme-btn--active' : ''}`}
                        onClick={() =>
                          onChangeVisualPrefs({ ...visualPrefs, tableTheme: theme.id })
                        }
                      >
                        <span
                          className="hud-theme-dot"
                          style={{
                            background: theme.swatch,
                            borderColor: theme.accent,
                          }}
                        />
                        <span>{theme.label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={visualPrefs.colorblindMode}
                  className={`hud-cb-toggle ${
                    visualPrefs.colorblindMode ? 'hud-cb-toggle--active' : ''
                  }`}
                  onClick={() =>
                    onChangeVisualPrefs({
                      ...visualPrefs,
                      colorblindMode: !visualPrefs.colorblindMode,
                    })
                  }
                >
                  <Eye size={14} />
                  <span>Modo daltónico</span>
                  <span className="hud-cb-toggle__state">
                    {visualPrefs.colorblindMode ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            )}
          </div>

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

      {/* Dramatic UNO / Catch Callout */}
      {activeFx && (activeFx.type === 'uno' || activeFx.type === 'catch') && (
        <div
          key={activeFx.id}
          className={`chaos-callout chaos-callout--${activeFx.type}`}
          aria-hidden="true"
        >
          {activeFx.type === 'uno' ? '¡UNO!' : '¡ATRAPADO! +2'}
        </div>
      )}

      {/* Mobile Opponents Strip */}
      <div className="opponents-strip">
        {opponents.map(({ player, index }) => {
          const isTurn = index === state.currentPlayerIndex;
          const canCatch = player.hand.length === 1 && !player.calledUno;
          const isBotThinking =
            isTurn && player.isBot && state.phase === 'playing' && !state.paused;

          return (
            <div
              key={player.id}
              className={`opponent-pill ${isTurn ? 'opponent-pill--active' : ''}`}
            >
              <div className="opponent-pill__meta">
                <AvatarMedallion
                  avatar={player.avatar}
                  isTurn={isTurn}
                  showSpeedRing={state.rules.speedMode && state.phase === 'playing'}
                  timerPct={timerPct}
                  timerColor={timerColor}
                  size="sm"
                />
                <span className="opponent-pill__name">{player.name}</span>
                {isBotThinking && (
                  <span className="bot-thinking-dots" aria-label="Pensando">
                    <i />
                    <i />
                    <i />
                  </span>
                )}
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
          const isBotThinking =
            isTurn && player.isBot && state.phase === 'playing' && !state.paused;

          return (
            <div
              key={player.id}
              className={`seat-desktop ${getDesktopSeatClass(pos, opponents.length)}`}
            >
              <div
                className={`seat-card ${isTurn ? 'seat-card--active' : ''}`}
              >
                <AvatarMedallion
                  avatar={player.avatar}
                  isTurn={isTurn}
                  showSpeedRing={state.rules.speedMode && state.phase === 'playing'}
                  timerPct={timerPct}
                  timerColor={timerColor}
                  size="md"
                />
                <div className="seat-card__info">
                  <strong style={{ fontSize: '0.86rem' }}>{player.name}</strong>
                  {isBotThinking && (
                    <span className="bot-thinking-dots" aria-label="Pensando">
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                </div>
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
                  {Array.from({ length: previewCount }).map((_, i) => {
                    const norm = i - (previewCount - 1) / 2;
                    return (
                      <div
                        key={i}
                        className="seat-fan__card"
                        style={{
                          transform: `translateY(${Math.abs(norm) * 2}px) rotate(${norm * 6}deg)`,
                        }}
                      >
                        <UnoCard faceDown size="xs" />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Center Arena */}
        <div className="center-arena">
          {/* SVG Directional Orbit Ring */}
          <svg
            className={`orbit-ring-svg orbit-ring-svg--${state.activeColor} ${
              state.direction === -1 ? 'orbit-ring-svg--reverse' : ''
            }`}
            viewBox="0 0 300 300"
            aria-hidden="true"
          >
            <g transform={state.direction === -1 ? 'scale(-1 1) translate(-300 0)' : undefined}>
              {[0, 90, 180, 270].map((deg) => (
                <g key={deg} transform={`rotate(${deg} 150 150)`}>
                  <path
                    d="M 150 18 A 132 132 0 0 1 258 76"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray="8 6"
                  />
                  <polygon points="262,82 250,74 261,66" fill="currentColor" />
                </g>
              ))}
            </g>
          </svg>

          {/* Reverse Shockwave / Swap Vortex */}
          {activeFx?.type === 'reverse' && (
            <div
              key={activeFx.id}
              className={`chaos-fx-reverse chaos-fx-reverse--${state.activeColor}`}
              aria-hidden="true"
            />
          )}
          {activeFx?.type === 'swap' && (
            <div key={activeFx.id} className="chaos-fx-vortex" aria-hidden="true" />
          )}

          <div className="piles-row">
            <button
              type="button"
              className={[
                'draw-pile-btn',
                shouldPulseDraw ? 'draw-pile-btn--pulse' : '',
                drawRecoil ? 'draw-pile-btn--recoil' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={onDraw}
              disabled={!isBottomTurn || Boolean(state.drawnPlayableCardId)}
              aria-label={`Robar carta del mazo (${state.drawPile.length} restantes)`}
            >
              <div className="draw-pile-stack">
                {Array.from({ length: stackLayers }).map((_, idx) => {
                  const depth = stackLayers - idx;
                  return (
                    <div
                      key={idx}
                      className="draw-pile__layer"
                      style={{
                        transform: `translate(${depth * 2}px, ${depth * 2.5}px)`,
                      }}
                      aria-hidden="true"
                    />
                  );
                })}
                <UnoCard faceDown size="md" />
              </div>
              <span className="draw-pile__count">{state.drawPile.length}</span>
            </button>

            <div className="discard-pile" aria-label="Pila de descarte">
              {topDiscard && (
                <div
                  key={`ring-${topDiscard.id}`}
                  className={`discard-impact-ring discard-impact-ring--${state.activeColor}`}
                  aria-hidden="true"
                />
              )}
              {visibleDiscards.map((card, i) => {
                const isTop = i === visibleDiscards.length - 1;
                return (
                  <div
                    key={card.id}
                    className={`discard-pile__card ${
                      isTop ? `discard-pile__card--slam-${slamOrigin}` : ''
                    }`}
                    style={
                      {
                        zIndex: i + 1,
                        transform: `rotate(${card.angle}deg)`,
                        '--card-angle': `${card.angle}deg`,
                      } as React.CSSProperties
                    }
                  >
                    <UnoCard
                      card={card}
                      size="md"
                      colorblindMode={visualPrefs.colorblindMode}
                      chaosZero={state.rules.zeroSwapHands && card.value === '0'}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="active-color-pill">
            <span
              className={`active-color-dot active-color-dot--${state.activeColor}`}
            />
            <span>
              {visualPrefs.colorblindMode
                ? `${COLORBLIND_SYMBOLS[state.activeColor].glyph} `
                : ''}
              Color: {COLOR_LABELS[state.activeColor]} ·{' '}
              {state.direction === 1 ? 'Horario ↻' : 'Antihorario ↺'}
            </span>
          </div>

          {state.pendingDraw > 0 && (
            <button
              type="button"
              className="stack-penalty-pill"
              style={{ transform: `scale(${stackScale})` }}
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

      {/* Pause Overlay */}
      {state.paused && state.phase === 'playing' && (
        <div className="pause-overlay" role="dialog" aria-modal="true" aria-label="Partida en pausa">
          <div className="pause-overlay__card">
            <div className="pause-overlay__icon">
              <Pause size={28} />
            </div>
            <h2 className="pause-overlay__title">Partida en pausa</h2>
            <p className="pause-overlay__desc">
              Los turnos y el reloj están detenidos hasta que reanudes.
            </p>
            <button
              type="button"
              className="pause-overlay__btn"
              onClick={onTogglePause}
            >
              <Play size={18} fill="currentColor" /> Reanudar partida
            </button>
          </div>
        </div>
      )}

      {/* Bottom Player Hand */}
      <PlayerHand
        player={bottomPlayer}
        state={state}
        isMyTurn={isBottomTurn}
        colorblindMode={visualPrefs.colorblindMode}
        onPlayCard={onPlayCard}
        onCallUno={() => onCallUno(bottomPlayer.id)}
        onPassTurn={onPassTurn}
      />
    </div>
  );
};
