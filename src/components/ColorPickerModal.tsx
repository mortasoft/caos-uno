import React, { useEffect } from 'react';
import type { CardColor } from '../types/game';
import { COLORBLIND_SYMBOLS } from '../utils/visualPrefs';
import './Modals.css';

interface ColorPickerModalProps {
  colorblindMode?: boolean;
  onSelect: (color: CardColor) => void;
  onCancel: () => void;
}

const COLOR_OPTIONS: { color: CardColor; label: string; keyHint: string }[] = [
  { color: 'red', label: 'Rojo', keyHint: '1' },
  { color: 'blue', label: 'Azul', keyHint: '2' },
  { color: 'green', label: 'Verde', keyHint: '3' },
  { color: 'yellow', label: 'Amarillo', keyHint: '4' },
];

export const ColorPickerModal: React.FC<ColorPickerModalProps> = ({
  colorblindMode = false,
  onSelect,
  onCancel,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      } else if (e.key === '1') {
        onSelect('red');
      } else if (e.key === '2') {
        onSelect('blue');
      } else if (e.key === '3') {
        onSelect('green');
      } else if (e.key === '4') {
        onSelect('yellow');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSelect, onCancel]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Elegir color">
      <div className="modal-card">
        <h2 className="modal-card__title">Elige el nuevo color</h2>
        <p className="modal-card__subtitle">
          Toca un sector o presiona 1–4 en el teclado
        </p>

        <div className="color-wheel-radial">
          {COLOR_OPTIONS.map((opt) => (
            <button
              key={opt.color}
              type="button"
              className={`color-sector color-sector--${opt.color}`}
              onClick={() => onSelect(opt.color)}
            >
              <span className="color-sector__label">
                {colorblindMode ? `${COLORBLIND_SYMBOLS[opt.color].glyph} ` : ''}
                {opt.label}
              </span>
              <span className="color-sector__key">Tecla {opt.keyHint}</span>
            </button>
          ))}

          <div className="color-wheel-hub" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 36 36">
              <path d="M18 4 A14 14 0 0 1 32 18 L18 18 Z" fill="#e63946" />
              <path d="M32 18 A14 14 0 0 1 18 32 L18 18 Z" fill="#2563eb" />
              <path d="M18 32 A14 14 0 0 1 4 18 L18 18 Z" fill="#eab308" />
              <path d="M4 18 A14 14 0 0 1 18 4 L18 18 Z" fill="#0ea567" />
              <circle cx="18" cy="18" r="14" fill="none" stroke="#fdfbf5" strokeWidth="2" />
            </svg>
          </div>
        </div>

        <button type="button" className="modal-cancel-btn" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  );
};
