import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Flame,
  Layers,
  Link2,
  Play,
  RefreshCw,
  Repeat,
  Timer,
  Users,
} from 'lucide-react';
import type { ChaosRules } from '../types/game';
import type { RoomSnapshot } from '../types/multiplayer';
import './LobbyScreen.css';
import './RoomLobbyScreen.css';

interface RoomLobbyScreenProps {
  room: RoomSnapshot;
  playerId: string;
  error: string | null;
  onUpdateRules: (rules: ChaosRules) => void;
  onStartGame: () => void;
  onLeave: () => void;
}

const RULE_ITEMS: {
  key: keyof ChaosRules;
  title: string;
  desc: string;
  icon: React.ReactNode;
}[] = [
  {
    key: 'stackDraw',
    title: 'Acumular +2 / +4',
    desc: 'Encadena +2 sobre +2 (o +4) y +4 sobre +4.',
    icon: <Layers size={20} />,
  },
  {
    key: 'drawUntilPlayable',
    title: 'Robar hasta poder jugar',
    desc: 'Sigues robando hasta encontrar una carta válida.',
    icon: <Repeat size={20} />,
  },
  {
    key: 'zeroSwapHands',
    title: 'Cambio de mano con el 0',
    desc: 'Al jugar un 0, todas las manos rotan en el sentido de juego.',
    icon: <RefreshCw size={20} />,
  },
  {
    key: 'speedMode',
    title: 'Modo Velocidad (7s)',
    desc: '7 segundos por turno o robas carta de penalización.',
    icon: <Timer size={20} />,
  },
];

export const RoomLobbyScreen: React.FC<RoomLobbyScreenProps> = ({
  room,
  playerId,
  error,
  onUpdateRules,
  onStartGame,
  onLeave,
}) => {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const isHost = room.hostId === playerId;
  const connectedCount = room.members.filter((m) => m.connected).length;
  const canStart = isHost && connectedCount >= 2;
  const emptySlots = Math.max(0, room.maxPlayers - room.members.length);

  const copyText = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const shareUrl = `${window.location.origin}${window.location.pathname}?sala=${room.code}`;

  const toggleRule = (key: keyof ChaosRules) => {
    if (!isHost) return;
    onUpdateRules({
      ...room.rules,
      [key]: !room.rules[key],
    });
  };

  return (
    <div className="room-lobby tabletop-bg">
      <div className="room-lobby__container">
        <div className="room-lobby__topbar">
          <button
            type="button"
            className="room-lobby__leave-btn"
            onClick={onLeave}
          >
            <ArrowLeft size={16} /> Salir de la sala
          </button>
          <span className="lobby__eyebrow">
            <Users size={14} /> Sala en tiempo real
          </span>
        </div>

        <div className="room-code-card">
          <div className="room-code-card__left">
            <span className="room-code-card__label">Código de sala</span>
            <span className="room-code-card__code">{room.code}</span>
          </div>

          <div className="room-code-card__actions">
            <button
              type="button"
              className="room-copy-btn"
              onClick={() => copyText(room.code, 'code')}
            >
              {copiedType === 'code' ? <Check size={16} /> : <Copy size={16} />}
              {copiedType === 'code' ? '¡Copiado!' : 'Copiar código'}
            </button>
            <button
              type="button"
              className="room-copy-btn room-copy-btn--primary"
              onClick={() => copyText(shareUrl, 'link')}
            >
              {copiedType === 'link' ? <Check size={16} /> : <Link2 size={16} />}
              {copiedType === 'link' ? '¡Enlace copiado!' : 'Copiar enlace'}
            </button>
          </div>
        </div>

        {error && (
          <div className="room-error-banner" role="alert">
            {error}
          </div>
        )}

        <div className="lobby__grid">
          {/* Players List */}
          <section className="lobby__panel" aria-label="Jugadores en la sala">
            <div className="lobby__panel-header">
              <h2 className="lobby__panel-title">
                <Users size={19} /> Jugadores ({room.members.length}/{room.maxPlayers})
              </h2>
            </div>

            <div className="room-members">
              {room.members.map((member) => (
                <div key={member.id} className="room-member-row">
                  <div className="room-member-row__info">
                    <span aria-hidden="true">{member.avatar}</span>
                    <span>{member.name}</span>
                  </div>
                  <div className="room-member-badges">
                    {member.id === playerId && (
                      <span className="room-badge room-badge--you">Tú</span>
                    )}
                    {member.isHost && (
                      <span className="room-badge room-badge--host">
                        <Crown size={12} /> Anfitrión
                      </span>
                    )}
                  </div>
                </div>
              ))}

              {Array.from({ length: emptySlots }).map((_, idx) => (
                <div
                  key={`empty-${idx}`}
                  className="room-member-row room-member-row--empty"
                >
                  Esperando jugador...
                </div>
              ))}
            </div>
          </section>

          {/* Synced Chaos Rules */}
          <section className="lobby__panel" aria-label="Reglas caóticas de la sala">
            <div className="lobby__panel-header">
              <h2 className="lobby__panel-title">
                <Flame size={19} /> Reglas Caóticas
              </h2>
              {!isHost && (
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  Solo el anfitrión puede cambiarlas
                </span>
              )}
            </div>

            <div className="lobby__rules">
              {RULE_ITEMS.map((rule) => {
                const enabled = room.rules[rule.key];
                return (
                  <button
                    key={rule.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    disabled={!isHost}
                    className={`rule-card ${enabled ? 'rule-card--active' : ''} ${
                      !isHost ? 'room-rule-readonly' : ''
                    }`}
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

        <div className="lobby__cta-bar">
          {isHost ? (
            <button
              type="button"
              className="lobby__start-btn"
              disabled={!canStart}
              style={!canStart ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
              onClick={onStartGame}
            >
              <Play size={20} fill="currentColor" />{' '}
              {canStart
                ? '¡Iniciar Partida!'
                : 'Esperando al menos 2 jugadores...'}
            </button>
          ) : (
            <div className="room-wait-hint">
              Esperando a que el anfitrión inicie la partida...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
