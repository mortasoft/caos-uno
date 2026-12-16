import React from 'react';
import type { Card, CardValue, WildColor } from '../types/game';
import { COLORBLIND_SYMBOLS } from '../utils/visualPrefs';
import './UnoCard.css';

interface UnoCardProps {
  card?: Card;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  playable?: boolean;
  dimmed?: boolean;
  highlighted?: boolean;
  colorblindMode?: boolean;
  chaosZero?: boolean;
  stackThreat?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
  className?: string;
  ariaLabel?: string;
}

function cornerLabel(value: CardValue): string {
  switch (value) {
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return '★';
    case 'wild4':
      return '+4';
    default:
      return value;
  }
}

function colorblindGlyph(color: WildColor): string {
  if (color === 'wild') return '✦';
  return COLORBLIND_SYMBOLS[color].glyph;
}

function Draw2Symbol({ color }: { color: WildColor }) {
  const fillMap: Record<WildColor, string> = {
    red: '#f24b58',
    blue: '#3b82f6',
    green: '#18c27b',
    yellow: '#facc15',
    wild: '#272a36',
  };
  const fill = fillMap[color] ?? '#fdfbf5';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
      <svg width="26" height="22" viewBox="0 0 30 24" aria-hidden="true">
        <rect
          x="3"
          y="5"
          width="13"
          height="17"
          rx="2.5"
          fill={fill}
          stroke="#fdfbf5"
          strokeWidth="1.7"
          transform="rotate(-8 9 13)"
        />
        <rect
          x="13"
          y="2"
          width="13"
          height="17"
          rx="2.5"
          fill={fill}
          stroke="#fdfbf5"
          strokeWidth="1.7"
          transform="rotate(8 19 10)"
        />
      </svg>
      <span style={{ fontSize: '0.92rem', lineHeight: 1 }}>+2</span>
    </div>
  );
}

function CenterSymbol({ value, color }: { value: CardValue; color: WildColor }) {
  if (value === 'skip') {
    return (
      <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <circle cx="18" cy="18" r="12" stroke="currentColor" strokeWidth="3.8" />
        <line
          x1="9.5"
          y1="26.5"
          x2="26.5"
          y2="9.5"
          stroke="currentColor"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (value === 'reverse') {
    return (
      <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path
          d="M11 12H26M26 12L21 7M26 12L21 17"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M25 24H10M10 24L15 19M10 24L15 29"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (value === 'draw2') {
    return <Draw2Symbol color={color} />;
  }

  if (value === 'wild') {
    return (
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <path d="M18 4 A14 14 0 0 1 32 18 L18 18 Z" fill="#e63946" />
        <path d="M32 18 A14 14 0 0 1 18 32 L18 18 Z" fill="#2563eb" />
        <path d="M18 32 A14 14 0 0 1 4 18 L18 18 Z" fill="#eab308" />
        <path d="M4 18 A14 14 0 0 1 18 4 L18 18 Z" fill="#0ea567" />
        <circle cx="18" cy="18" r="14" fill="none" stroke="#fdfbf5" strokeWidth="2.2" />
      </svg>
    );
  }

  if (value === 'wild4') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
        <svg width="28" height="22" viewBox="0 0 36 26" aria-hidden="true">
          <rect x="2" y="8" width="11" height="15" rx="2.5" fill="#e63946" stroke="#fdfbf5" strokeWidth="1.6" />
          <rect x="9" y="5" width="11" height="15" rx="2.5" fill="#2563eb" stroke="#fdfbf5" strokeWidth="1.6" />
          <rect x="16" y="3" width="11" height="15" rx="2.5" fill="#eab308" stroke="#fdfbf5" strokeWidth="1.6" />
          <rect x="23" y="7" width="11" height="15" rx="2.5" fill="#0ea567" stroke="#fdfbf5" strokeWidth="1.6" />
        </svg>
        <span style={{ fontSize: '0.95rem', lineHeight: 1 }}>+4</span>
      </div>
    );
  }

  if (value === '6' || value === '9') {
    return <span className="uno-card__underline">{value}</span>;
  }

  return <span>{cornerLabel(value)}</span>;
}

export const UnoCard: React.FC<UnoCardProps> = ({
  card,
  faceDown = false,
  size = 'md',
  playable = false,
  dimmed = false,
  highlighted = false,
  colorblindMode = false,
  chaosZero = false,
  stackThreat = false,
  onClick,
  style,
  className = '',
  ariaLabel,
}) => {
  const isInteractive = Boolean(onClick);
  const colorClass = faceDown || !card ? 'uno-card--back' : `uno-card--${card.color}`;

  const classes = [
    'uno-card',
    `uno-card--${size}`,
    colorClass,
    isInteractive ? 'uno-card--interactive' : '',
    playable ? 'uno-card--playable' : '',
    dimmed ? 'uno-card--dimmed' : '',
    highlighted ? 'uno-card--highlighted' : '',
    chaosZero ? 'uno-card--chaos-zero' : '',
    stackThreat ? 'uno-card--stack-threat' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!onClick) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  return (
    <div
      className={classes}
      style={style}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      aria-label={ariaLabel}
    >
      <div className="uno-card__face">
        <div className="uno-card__oval" />
        <div className="uno-card__sheen" aria-hidden="true" />
        {faceDown || !card ? (
          <>
            <div className="uno-card__back-pattern" aria-hidden="true" />
            <span className="uno-card__back-badge">CAOS</span>
          </>
        ) : (
          <>
            {size !== 'xs' && (
              <>
                <span className="uno-card__corner uno-card__corner--tl">
                  <span>{cornerLabel(card.value)}</span>
                  {colorblindMode && (
                    <span className="uno-card__cb-suit" aria-hidden="true">
                      {colorblindGlyph(card.color)}
                    </span>
                  )}
                </span>
                <span className="uno-card__corner uno-card__corner--br">
                  <span>{cornerLabel(card.value)}</span>
                  {colorblindMode && (
                    <span className="uno-card__cb-suit" aria-hidden="true">
                      {colorblindGlyph(card.color)}
                    </span>
                  )}
                </span>
              </>
            )}
            {chaosZero && size !== 'xs' && (
              <span className="uno-card__zero-pip" title="Cambio de manos" aria-hidden="true">
                ⇄
              </span>
            )}
            <div className="uno-card__center">
              <CenterSymbol value={card.value} color={card.color} />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
