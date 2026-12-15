import { useCallback, useEffect, useRef, useState } from 'react';
import type { CardColor, ChaosRules, GameState } from '../types/game';
import type {
  ClientMessage,
  RoomSnapshot,
  ServerMessage,
} from '../types/multiplayer';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';

function resolveWsUrl(): string {
  const custom = import.meta.env.VITE_WS_URL as string | undefined;
  if (custom) return custom;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function useMultiplayerRoom() {
  const wsRef = useRef<WebSocket | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('idle');
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [onlineGame, setOnlineGame] = useState<GameState | null>(null);
  const [turnDeadlineMs, setTurnDeadlineMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resetState = useCallback(() => {
    setRoom(null);
    setPlayerId(null);
    setOnlineGame(null);
    setTurnDeadlineMs(null);
  }, []);

  const closeSocket = useCallback(() => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
    setConnectionStatus('idle');
  }, []);

  useEffect(() => {
    return () => {
      closeSocket();
    };
  }, [closeSocket]);

  const ensureConnected = useCallback((): Promise<WebSocket> => {
    const existing = wsRef.current;
    if (existing && existing.readyState === WebSocket.OPEN) {
      return Promise.resolve(existing);
    }

    if (existing) {
      existing.close();
    }

    setConnectionStatus('connecting');
    setError(null);

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(resolveWsUrl());
      wsRef.current = ws;

      let settled = false;

      ws.onopen = () => {
        settled = true;
        setConnectionStatus('connected');
        resolve(ws);
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          setConnectionStatus('error');
          setError('No se pudo conectar al servidor de salas.');
          reject(new Error('WebSocket connection failed'));
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
          setConnectionStatus('idle');
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as ServerMessage;
          if (msg.type === 'room_joined') {
            setPlayerId(msg.playerId);
            setRoom(msg.room);
            setOnlineGame(null);
            setError(null);
          } else if (msg.type === 'room_updated') {
            setRoom(msg.room);
            if (msg.room.status === 'waiting') {
              setOnlineGame(null);
              setTurnDeadlineMs(null);
            }
          } else if (msg.type === 'game_state') {
            setOnlineGame(msg.state);
            setTurnDeadlineMs(msg.turnDeadlineMs);
          } else if (msg.type === 'error') {
            setError(msg.message);
          } else if (msg.type === 'room_closed') {
            setError(msg.reason);
            resetState();
            closeSocket();
          }
        } catch {
          // Ignore malformed server payload
        }
      };
    });
  }, [closeSocket, resetState]);

  const send = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(msg));
  }, []);

  const createRoom = useCallback(
    async (name: string, rules: ChaosRules) => {
      try {
        const ws = await ensureConnected();
        ws.send(JSON.stringify({ type: 'create_room', name, rules } satisfies ClientMessage));
      } catch {
        // Error state already updated
      }
    },
    [ensureConnected],
  );

  const joinRoom = useCallback(
    async (code: string, name: string) => {
      const cleaned = code.trim().toUpperCase();
      if (cleaned.length !== 4) {
        setError('Ingresa un código de sala de 4 caracteres.');
        return;
      }
      try {
        const ws = await ensureConnected();
        ws.send(
          JSON.stringify({
            type: 'join_room',
            code: cleaned,
            name,
          } satisfies ClientMessage),
        );
      } catch {
        // Error state already updated
      }
    },
    [ensureConnected],
  );

  const leaveRoom = useCallback(() => {
    send({ type: 'leave_room' });
    resetState();
    closeSocket();
  }, [send, resetState, closeSocket]);

  return {
    connectionStatus,
    room,
    playerId,
    onlineGame,
    turnDeadlineMs,
    error,
    clearError: () => setError(null),
    createRoom,
    joinRoom,
    updateRules: (rules: ChaosRules) => send({ type: 'update_rules', rules }),
    startGame: () => send({ type: 'start_game' }),
    playCard: (cardId: string, chosenColor?: CardColor) =>
      send({ type: 'play_card', cardId, chosenColor }),
    drawCard: () => send({ type: 'draw_card' }),
    passTurn: () => send({ type: 'pass_turn' }),
    callUno: () => send({ type: 'call_uno' }),
    catchUno: (targetPlayerId: string) =>
      send({ type: 'catch_uno', targetPlayerId }),
    rematch: () => send({ type: 'rematch' }),
    returnToRoom: () => send({ type: 'return_to_room' }),
    leaveRoom,
  };
}
