import React, { useEffect } from 'react';
import type { CardColor } from '../types/game';
import './Modals.css';

interface ColorPickerModalProps {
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
          Toca un color o presiona 1–4 en el teclado
        </p>

        <div className="color-wheel">
          {COLOR_OPTIONS.map((opt) => (
            <button
              key={opt.color}
              type="button"
              className={`color-wheel__btn color-wheel__btn--${opt.color}`}
              onClick={() => onSelect(opt.color)}
            >
              <span>{opt.label}</span>
              <span className="color-wheel__key">Tecla {opt.keyHint}</span>
            </button>
          ))}
        </div>

        <button type="button" className="modal-cancel-btn" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  );
};
