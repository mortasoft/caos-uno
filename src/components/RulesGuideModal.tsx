import React from 'react';
import { X } from 'lucide-react';
import type { ChaosRules } from '../types/game';
import './Modals.css';

interface RulesGuideModalProps {
  rules: ChaosRules;
  onClose: () => void;
}

export const RulesGuideModal: React.FC<RulesGuideModalProps> = ({
  rules,
  onClose,
}) => {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Guía de reglas">
      <div className="modal-card">
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Cerrar reglas"
        >
          <X size={18} />
        </button>

        <h2 className="modal-card__title">Reglas de la Mesa</h2>
        <p className="modal-card__subtitle">
          Base clásica + reglas caóticas activas en esta partida
        </p>

        <div className="rules-list">
          <div className="rules-list__item">
            <strong>Base UNO:</strong> Combina por color, número o símbolo. Cuando te queden 1 o 2 cartas, pulsa <strong>¡UNO!</strong> antes de que te atrapen (+2 de penalización).
          </div>

          <div className="rules-list__item">
            <strong>Acumular +2 / +4 ({rules.stackDraw ? 'ACTIVA' : 'Inactiva'}):</strong>{' '}
            {rules.stackDraw
              ? 'Puedes responder a un +2 con otro +2 o un +4, y a un +4 con otro +4.'
              : 'Quien recibe +2 o +4 roba inmediatamente y pierde su turno.'}
          </div>

          <div className="rules-list__item">
            <strong>Robar hasta poder jugar ({rules.drawUntilPlayable ? 'ACTIVA' : 'Inactiva'}):</strong>{' '}
            {rules.drawUntilPlayable
              ? 'Si robas del mazo, sigues robando hasta obtener una carta jugable.'
              : 'Solo robas 1 carta; si es jugable puedes tirarla o pasar.'}
          </div>

          <div className="rules-list__item">
            <strong>Cambio de mano con el 0 ({rules.zeroSwapHands ? 'ACTIVA' : 'Inactiva'}):</strong>{' '}
            {rules.zeroSwapHands
              ? 'Jugar un 0 rota todas las manos en la dirección actual (salvo si es tu última carta).'
              : 'El 0 funciona como un número normal.'}
          </div>

          <div className="rules-list__item">
            <strong>Modo Velocidad ({rules.speedMode ? 'ACTIVA' : 'Inactiva'}):</strong>{' '}
            {rules.speedMode
              ? '7 segundos por turno. Si se agota el reloj, robas carta automáticamente.'
              : 'Sin límite de tiempo por turno.'}
          </div>
        </div>
      </div>
    </div>
  );
};
