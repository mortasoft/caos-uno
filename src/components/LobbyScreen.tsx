import React, { useEffect, useState } from 'react';
import {
  Bot,
  Eye,
  Flame,
  Globe,
  Layers,
  LogIn,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import type { AIDifficulty, ChaosRules, GameMode, LobbyConfig } from '../types/game';
import { TABLE_THEMES, type VisualPrefs } from '../utils/visualPrefs';
import { UnoCard } from './UnoCard';
import './LobbyScreen.css';

interface LobbyScreenProps {
  config: LobbyConfig;
  visualPrefs: VisualPrefs;
  initialRoomCode?: string;
  onlineError?: string | null;
  isConnecting?: boolean;
  onChange: (next: LobbyConfig) => void;
  onChangeVisualPrefs: (next: VisualPrefs) => void;
  onStart: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onClearError?: () => void;
}

interface RuleMeta {
  key: keyof ChaosRules;
  title: string;
  desc: string;
  icon: React.ReactNode;
}

const CHAOS_RULES_META: RuleMeta[] = [
  {
    key: 'stackDraw',
    title: 'Acumular +2 / +4',
    desc: 'Encadena +2 sobre +2 (o +4) y +4 sobre +4. Quien no pueda responder se lleva todo el pozo.',
    icon: <Layers size={20} />,
  },
  {
    key: 'drawUntilPlayable',
    title: 'Robar hasta poder jugar',
    desc: 'Si no tienes carta válida, sigues robando automáticamente hasta encontrar una jugable.',
    icon: <Repeat size={20} />,
  },
  {
    key: 'zeroSwapHands',
    title: 'Cambio de mano con el 0',
    desc: 'Cada vez que alguien juega un 0, todas las manos rotan en el sentido actual de juego.',
    icon: <RefreshCw size={20} />,
  },
  {
    key: 'speedMode',
    title: 'Modo Velocidad (7s)',
    desc: 'Solo 7 segundos por turno. Si el reloj llega a cero, robas carta de penalización.',
    icon: <Timer size={20} />,
  },
];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  config,
  visualPrefs,
  initialRoomCode = '',
  onlineError = null,
  isConnecting = false,
  onChange,
  onChangeVisualPrefs,
  onStart,
  onCreateRoom,
  onJoinRoom,
  onClearError,
}) => {
  const [joinCode, setJoinCode] = useState(initialRoomCode);

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(initialRoomCode);
    }
  }, [initialRoomCode]);

  const setMode = (mode: GameMode) => {
    onClearError?.();
    onChange({ ...config, mode });
  };

  const setPlayerCount = (playerCount: 2 | 3 | 4) => {
    onChange({ ...config, playerCount });
  };

  const setDifficulty = (aiDifficulty: AIDifficulty) => {
    onChange({ ...config, aiDifficulty });
  };

  const setPlayerName = (index: number, name: string) => {
    const nextNames = [...config.playerNames];
    nextNames[index] = name;
    onChange({ ...config, playerNames: nextNames });
  };

  const toggleRule = (key: keyof ChaosRules) => {
    onChange({
      ...config,
      rules: {
        ...config.rules,
        [key]: !config.rules[key],
      },
    });
  };

  const applyPreset = (preset: 'classic' | 'chaos' | 'lightning') => {
    if (preset === 'classic') {
      onChange({
        ...config,
        rules: {
          stackDraw: false,
          drawUntilPlayable: false,
          zeroSwapHands: false,
          speedMode: false,
        },
      });
    } else if (preset === 'chaos') {
      onChange({
        ...config,
        rules: {
          stackDraw: true,
          drawUntilPlayable: true,
          zeroSwapHands: true,
          speedMode: true,
        },
      });
    } else {
      onChange({
        ...config,
        rules: {
          stackDraw: true,
          drawUntilPlayable: false,
          zeroSwapHands: false,
          speedMode: true,
        },
      });
    }
  };

  const activeCount = Object.values(config.rules).filter(Boolean).length;
  const activePreset =
    !config.rules.stackDraw &&
    !config.rules.drawUntilPlayable &&
    !config.rules.zeroSwapHands &&
    !config.rules.speedMode
      ? 'classic'
      : config.rules.stackDraw &&
          config.rules.drawUntilPlayable &&
          config.rules.zeroSwapHands &&
          config.rules.speedMode
        ? 'chaos'
        : config.rules.stackDraw &&
            !config.rules.drawUntilPlayable &&
            !config.rules.zeroSwapHands &&
            config.rules.speedMode
          ? 'lightning'
          : null;

  return (
    <div className="lobby tabletop-bg">
      <div className="lobby__container">
        {/* Appearance & Accessibility Bar */}
        <div className="lobby__prefs-bar" aria-label="Personalización visual">
          <div className="lobby__theme-group">
            <span className="lobby__prefs-label">
              <Palette size={14} /> Tapete
            </span>
            <div className="lobby__theme-pills">
              {TABLE_THEMES.map((theme) => {
                const active = visualPrefs.tableTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className={`lobby__theme-pill ${active ? 'lobby__theme-pill--active' : ''}`}
                    onClick={() =>
                      onChangeVisualPrefs({ ...visualPrefs, tableTheme: theme.id })
                    }
                  >
                    <span
                      className="lobby__theme-dot"
                      style={{ background: theme.swatch, borderColor: theme.accent }}
                    />
                    {theme.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={visualPrefs.colorblindMode}
            className={`lobby__cb-btn ${
              visualPrefs.colorblindMode ? 'lobby__cb-btn--active' : ''
            }`}
            onClick={() =>
              onChangeVisualPrefs({
                ...visualPrefs,
                colorblindMode: !visualPrefs.colorblindMode,
              })
            }
          >
            <Eye size={14} />
            <span>Modo daltónico (◆●▲■)</span>
          </button>
        </div>

        <header className="lobby__hero">
          <div className="lobby__brand">
            <span className="lobby__eyebrow">
              <Flame size={14} /> Mesa de Cartas Rápida
            </span>
            <h1 className="lobby__title">
              CAOS <span className="lobby__title-accent">UNO</span>
            </h1>
            <p className="lobby__subtitle">
              Activa reglas caóticas en el lobby, encadena castigos y sobrevive
              al cambio de manos en partidas veloces.
            </p>
          </div>

          <div className="lobby__fan" aria-hidden="true">
            <div className="lobby__fan-glow" />
            <div
              className="lobby__fan-card lobby__fan-card--1"
              style={{ transform: 'translateX(-34px) rotate(-18deg)' }}
            >
              <UnoCard
                size="sm"
                colorblindMode={visualPrefs.colorblindMode}
                chaosZero={config.rules.zeroSwapHands}
                card={{ id: 'demo-1', color: 'blue', value: '0', angle: 0 }}
              />
            </div>
            <div
              className="lobby__fan-card lobby__fan-card--2"
              style={{ transform: 'translateX(-14px) rotate(-4deg)' }}
            >
              <UnoCard
                size="sm"
                colorblindMode={visualPrefs.colorblindMode}
                card={{ id: 'demo-2', color: 'red', value: 'draw2', angle: 0 }}
              />
            </div>
            <div
              className="lobby__fan-card lobby__fan-card--3"
              style={{ transform: 'translateX(8px) rotate(14deg)' }}
            >
              <UnoCard
                size="sm"
                colorblindMode={visualPrefs.colorblindMode}
                card={{ id: 'demo-3', color: 'wild', value: 'wild4', angle: 0 }}
              />
            </div>
          </div>
        </header>

        <div className="lobby__grid">
          {/* Match Setup Panel */}
          <section className="lobby__panel" aria-label="Configuración de partida">
            <div className="lobby__panel-header">
              <h2 className="lobby__panel-title">
                <Users size={19} /> Mesa y Jugadores
              </h2>
            </div>

            <div className="lobby__field">
              <span className="lobby__label">Modo de juego</span>
              <div className="lobby__segmented">
                <button
                  type="button"
                  className={`lobby__seg-btn ${config.mode === 'ai' ? 'lobby__seg-btn--active' : ''}`}
                  onClick={() => setMode('ai')}
                >
                  <Bot size={17} /> vs IA
                </button>
                <button
                  type="button"
                  className={`lobby__seg-btn ${config.mode === 'online' ? 'lobby__seg-btn--active' : ''}`}
                  onClick={() => setMode('online')}
                >
                  <Globe size={17} /> Multijugador
                </button>
              </div>
              {config.mode === 'online' && (
                <span className="lobby__mode-hint">
                  Salas en tiempo real por WebSocket para jugar desde varios dispositivos.
                </span>
              )}
            </div>

            {config.mode === 'ai' ? (
              <>
                <div className="lobby__field">
                  <span className="lobby__label">Jugadores</span>
                  <div className="lobby__segmented lobby__segmented--3">
                    {([2, 3, 4] as const).map((count) => (
                      <button
                        key={count}
                        type="button"
                        className={`lobby__seg-btn ${config.playerCount === count ? 'lobby__seg-btn--active' : ''}`}
                        onClick={() => setPlayerCount(count)}
                      >
                        {count}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lobby__field">
                  <span className="lobby__label">Inteligencia Artificial</span>
                  <div className="lobby__segmented">
                    <button
                      type="button"
                      className={`lobby__seg-btn ${config.aiDifficulty === 'normal' ? 'lobby__seg-btn--active' : ''}`}
                      onClick={() => setDifficulty('normal')}
                    >
                      Normal
                    </button>
                    <button
                      type="button"
                      className={`lobby__seg-btn ${config.aiDifficulty === 'chaotic' ? 'lobby__seg-btn--active' : ''}`}
                      onClick={() => setDifficulty('chaotic')}
                    >
                      <Zap size={16} /> Caótica
                    </button>
                  </div>
                </div>

                <div className="lobby__field">
                  <span className="lobby__label">Tu nombre</span>
                  <input
                    type="text"
                    maxLength={16}
                    className="lobby__input"
                    value={config.playerNames[0] ?? ''}
                    placeholder="Jugador 1"
                    onChange={(e) => setPlayerName(0, e.target.value)}
                    aria-label="Tu nombre"
                  />
                </div>
              </>
            ) : (
              <div className="lobby__online-box">
                <div className="lobby__field">
                  <span className="lobby__label">Tu nombre</span>
                  <input
                    type="text"
                    maxLength={16}
                    className="lobby__input"
                    value={config.playerNames[0] ?? ''}
                    placeholder="Tu nombre"
                    onChange={(e) => setPlayerName(0, e.target.value)}
                    aria-label="Tu nombre"
                  />
                </div>

                {onlineError && (
                  <div className="lobby__online-error" role="alert">
                    {onlineError}
                  </div>
                )}

                <button
                  type="button"
                  className="lobby__create-room-btn"
                  disabled={isConnecting}
                  onClick={onCreateRoom}
                >
                  <Plus size={18} />
                  {isConnecting ? 'Conectando...' : 'Crear sala nueva'}
                </button>

                <div className="lobby__divider">
                  <span>o únete a una existente</span>
                </div>

                <form
                  className="lobby__join-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onJoinRoom(joinCode);
                  }}
                >
                  <input
                    type="text"
                    maxLength={4}
                    className="lobby__input lobby__code-input"
                    value={joinCode}
                    placeholder="CÓDIGO"
                    onChange={(e) => {
                      onClearError?.();
                      setJoinCode(e.target.value.toUpperCase());
                    }}
                    aria-label="Código de sala"
                  />
                  <button
                    type="submit"
                    className="lobby__join-btn"
                    disabled={isConnecting}
                  >
                    <LogIn size={17} /> Unirse
                  </button>
                </form>
              </div>
            )}
          </section>

          {/* Chaos Rules Panel */}
          <section className="lobby__panel" aria-label="Reglas caóticas">
            <div className="lobby__panel-header">
              <h2 className="lobby__panel-title">
                <Flame size={19} /> Reglas Caóticas ({activeCount}/4)
              </h2>
              <div className="lobby__presets">
                <button
                  type="button"
                  className={`lobby__preset-btn ${
                    activePreset === 'classic' ? 'lobby__preset-btn--selected' : ''
                  }`}
                  onClick={() => applyPreset('classic')}
                >
                  Clásico
                </button>
                <button
                  type="button"
                  className={`lobby__preset-btn ${
                    activePreset === 'lightning' ? 'lobby__preset-btn--selected' : ''
                  }`}
                  onClick={() => applyPreset('lightning')}
                >
                  Relámpago
                </button>
                <button
                  type="button"
                  className={`lobby__preset-btn lobby__preset-btn--chaos ${
                    activePreset === 'chaos' ? 'lobby__preset-btn--chaos-selected' : ''
                  }`}
                  onClick={() => applyPreset('chaos')}
                >
                  Caos Total
                </button>
              </div>
            </div>

            <div className="lobby__rules">
              {CHAOS_RULES_META.map((rule) => {
                const enabled = config.rules[rule.key];
                return (
                  <button
                    key={rule.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    className={`rule-card ${enabled ? 'rule-card--active' : ''}`}
                    onClick={() => toggleRule(rule.key)}
                  >
                    <div className="rule-card__left">
                      <div className="rule-card__icon">{rule.icon}</div>
                      <div className="rule-card__text">
                        <span className="rule-card__title">{rule.title}</span>
                        <span className="rule-card__desc">{rule.desc}</span>
                      </div>
                    </div>
                    <div className="rule-switch" aria-hidden="true">
                      <div className="rule-switch__thumb" />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {config.mode === 'ai' && (
          <div className="lobby__cta-bar">
            <button
              type="button"
              className="lobby__start-btn"
              onClick={onStart}
            >
              <Play size={20} fill="currentColor" /> ¡Repartir Cartas!
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
