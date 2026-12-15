import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Duplex } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import { chooseBotAction } from '../src/engine/ai';
import {
  callUno,
  catchUnoFailure,
  createOnlineGame,
  drawAction,
  handleSpeedTimeout,
  passTurnAfterDraw,
  playCard,
} from '../src/engine/gameEngine';
import type { Card, ChaosRules, GameState } from '../src/types/game';
import type {
  ClientMessage,
  RoomMember,
  RoomSnapshot,
  ServerMessage,
} from '../src/types/multiplayer';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const AVATARS = ['🔥', '🌟', '💎', '🎲', '⚡', '🦊'];
const TURN_LIMIT_MS = 7000;
const DISCONNECT_AUTOPLAY_MS = 1200;

interface InternalMember extends RoomMember {
  ws: WebSocket | null;
}

interface InternalRoom {
  code: string;
  hostId: string;
  members: InternalMember[];
  rules: ChaosRules;
  status: 'waiting' | 'playing' | 'finished';
  game: GameState | null;
  turnDeadlineMs: number | null;
  speedTimer: ReturnType<typeof setTimeout> | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

interface ClientSession {
  ws: WebSocket;
  playerId: string | null;
  roomCode: string | null;
}

function makeRoomCode(existing: Map<string, InternalRoom>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    if (!existing.has(code)) {
      return code;
    }
  }
  return randomUUID().slice(0, 4).toUpperCase();
}

function sanitizeName(raw: string, fallback: string): string {
  const trimmed = raw.trim().slice(0, 16);
  return trimmed.length > 0 ? trimmed : fallback;
}

function toSnapshot(room: InternalRoom): RoomSnapshot {
  return {
    code: room.code,
    hostId: room.hostId,
    members: room.members.map(({ ws: _ws, ...member }) => ({ ...member })),
    rules: { ...room.rules },
    status: room.status,
    maxPlayers: 4,
  };
}

function hiddenCard(id: string): Card {
  return { id, color: 'wild', value: '0', angle: 0 };
}

export function sanitizeStateForPlayer(
  state: GameState,
  recipientPlayerId: string,
): GameState {
  if (state.phase === 'finished') {
    return state;
  }

  return {
    ...state,
    drawPile: state.drawPile.map((_, idx) => hiddenCard(`hidden-draw-${idx}`)),
    players: state.players.map((player) =>
      player.id === recipientPlayerId
        ? player
        : {
            ...player,
            hand: player.hand.map((_, idx) =>
              hiddenCard(`hidden-${player.id}-${idx}`),
            ),
          },
    ),
  };
}

function sendJson(ws: WebSocket | null, payload: ServerMessage) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

export function attachRoomWebSocketServer(
  httpServer: HttpServer,
  path = '/ws',
) {
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map<string, InternalRoom>();
  const sessions = new Map<WebSocket, ClientSession>();

  const clearRoomTimers = (room: InternalRoom) => {
    if (room.speedTimer) {
      clearTimeout(room.speedTimer);
      room.speedTimer = null;
    }
    if (room.disconnectTimer) {
      clearTimeout(room.disconnectTimer);
      room.disconnectTimer = null;
    }
  };

  const broadcastRoom = (room: InternalRoom) => {
    const snapshot = toSnapshot(room);
    for (const member of room.members) {
      sendJson(member.ws, { type: 'room_updated', room: snapshot });
    }
  };

  const broadcastGameState = (room: InternalRoom) => {
    if (!room.game) return;
    for (const member of room.members) {
      sendJson(member.ws, {
        type: 'game_state',
        state: sanitizeStateForPlayer(room.game, member.id),
        turnDeadlineMs: room.turnDeadlineMs,
      });
    }
  };

  const scheduleTurnAutomation = (room: InternalRoom) => {
    clearRoomTimers(room);
    const game = room.game;
    if (!game || game.phase !== 'playing') {
      room.turnDeadlineMs = null;
      return;
    }

    const currentPlayer = game.players[game.currentPlayerIndex];
    const currentMember = room.members.find((m) => m.id === currentPlayer?.id);

    // If current turn belongs to a disconnected player, auto-play so the room never stalls
    if (currentMember && !currentMember.connected) {
      room.disconnectTimer = setTimeout(() => {
        if (!room.game || room.game.phase !== 'playing') return;
        const active = room.game.players[room.game.currentPlayerIndex];
        const decision = chooseBotAction(room.game);
        let next: GameState;
        if (decision.type === 'play') {
          next = playCard(
            room.game,
            active.id,
            decision.cardId,
            decision.chosenColor,
          );
        } else if (decision.type === 'pass') {
          next = passTurnAfterDraw(room.game, active.id);
        } else {
          next = drawAction(room.game, active.id);
        }
        applyUpdatedGame(room, next);
      }, DISCONNECT_AUTOPLAY_MS);
    }

    if (game.rules.speedMode) {
      room.turnDeadlineMs = Date.now() + TURN_LIMIT_MS;
      room.speedTimer = setTimeout(() => {
        if (!room.game || room.game.phase !== 'playing') return;
        const next = handleSpeedTimeout(room.game);
        applyUpdatedGame(room, next);
      }, TURN_LIMIT_MS);
    } else {
      room.turnDeadlineMs = null;
    }
  };

  const applyUpdatedGame = (room: InternalRoom, nextGame: GameState) => {
    room.game = nextGame;
    if (nextGame.phase === 'finished') {
      room.status = 'finished';
      room.turnDeadlineMs = null;
      clearRoomTimers(room);
      broadcastRoom(room);
      broadcastGameState(room);
      return;
    }

    scheduleTurnAutomation(room);
    broadcastGameState(room);
  };

  const leaveCurrentRoom = (session: ClientSession) => {
    if (!session.roomCode || !session.playerId) return;
    const room = rooms.get(session.roomCode);
    const playerId = session.playerId;
    session.roomCode = null;
    session.playerId = null;

    if (!room) return;

    if (room.status === 'waiting') {
      room.members = room.members.filter((m) => m.id !== playerId);
      if (room.members.length === 0) {
        clearRoomTimers(room);
        rooms.delete(room.code);
        return;
      }
      if (room.hostId === playerId) {
        room.hostId = room.members[0].id;
        room.members = room.members.map((m, idx) => ({
          ...m,
          isHost: idx === 0,
        }));
      }
      broadcastRoom(room);
      return;
    }

    // During playing or finished
    room.members = room.members.map((m) =>
      m.id === playerId ? { ...m, connected: false, ws: null } : m,
    );

    const connectedMembers = room.members.filter((m) => m.connected);
    if (connectedMembers.length === 0) {
      clearRoomTimers(room);
      rooms.delete(room.code);
      return;
    }

    if (room.hostId === playerId) {
      const nextHost = connectedMembers[0];
      room.hostId = nextHost.id;
      room.members = room.members.map((m) => ({
        ...m,
        isHost: m.id === nextHost.id,
      }));
    }

    broadcastRoom(room);

    if (room.status === 'playing' && room.game) {
      const active = room.game.players[room.game.currentPlayerIndex];
      if (active?.id === playerId) {
        scheduleTurnAutomation(room);
      }
    }
  };

  const handleMessage = (session: ClientSession, rawData: string) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(rawData) as ClientMessage;
    } catch {
      sendJson(session.ws, { type: 'error', message: 'Mensaje inválido.' });
      return;
    }

    if (msg.type === 'create_room') {
      leaveCurrentRoom(session);
      const code = makeRoomCode(rooms);
      const playerId = `p-${randomUUID().slice(0, 8)}`;
      const member: InternalMember = {
        id: playerId,
        name: sanitizeName(msg.name, 'Anfitrión'),
        avatar: AVATARS[0],
        connected: true,
        isHost: true,
        ws: session.ws,
      };
      const room: InternalRoom = {
        code,
        hostId: playerId,
        members: [member],
        rules: { ...msg.rules },
        status: 'waiting',
        game: null,
        turnDeadlineMs: null,
        speedTimer: null,
        disconnectTimer: null,
      };
      rooms.set(code, room);
      session.playerId = playerId;
      session.roomCode = code;
      sendJson(session.ws, {
        type: 'room_joined',
        playerId,
        room: toSnapshot(room),
      });
      return;
    }

    if (msg.type === 'join_room') {
      const code = msg.code.trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        sendJson(session.ws, {
          type: 'error',
          message: `No existe ninguna sala con el código "${code}".`,
        });
        return;
      }
      if (room.status !== 'waiting') {
        sendJson(session.ws, {
          type: 'error',
          message: 'La partida de esta sala ya comenzó.',
        });
        return;
      }
      if (room.members.length >= 4) {
        sendJson(session.ws, {
          type: 'error',
          message: 'La sala está llena (máximo 4 jugadores).',
        });
        return;
      }

      leaveCurrentRoom(session);
      const playerId = `p-${randomUUID().slice(0, 8)}`;
      const member: InternalMember = {
        id: playerId,
        name: sanitizeName(msg.name, `Jugador ${room.members.length + 1}`),
        avatar: AVATARS[room.members.length % AVATARS.length],
        connected: true,
        isHost: false,
        ws: session.ws,
      };
      room.members.push(member);
      session.playerId = playerId;
      session.roomCode = code;

      sendJson(session.ws, {
        type: 'room_joined',
        playerId,
        room: toSnapshot(room),
      });
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'leave_room') {
      leaveCurrentRoom(session);
      return;
    }

    const room = session.roomCode ? rooms.get(session.roomCode) : undefined;
    const playerId = session.playerId;
    if (!room || !playerId) {
      sendJson(session.ws, {
        type: 'error',
        message: 'No estás conectado a ninguna sala.',
      });
      return;
    }

    if (msg.type === 'update_rules') {
      if (room.hostId !== playerId || room.status !== 'waiting') {
        sendJson(session.ws, {
          type: 'error',
          message: 'Solo el anfitrión puede cambiar las reglas en espera.',
        });
        return;
      }
      room.rules = { ...msg.rules };
      broadcastRoom(room);
      return;
    }

    if (msg.type === 'start_game') {
      if (room.hostId !== playerId) {
        sendJson(session.ws, {
          type: 'error',
          message: 'Solo el anfitrión puede iniciar la partida.',
        });
        return;
      }
      const connected = room.members.filter((m) => m.connected);
      if (connected.length < 2) {
        sendJson(session.ws, {
          type: 'error',
          message: 'Se necesitan al menos 2 jugadores para empezar.',
        });
        return;
      }

      room.status = 'playing';
      room.game = createOnlineGame(connected, room.rules);
      scheduleTurnAutomation(room);
      broadcastRoom(room);
      broadcastGameState(room);
      return;
    }

    if (msg.type === 'rematch') {
      if (room.hostId !== playerId || room.status !== 'finished') {
        return;
      }
      const connected = room.members.filter((m) => m.connected);
      if (connected.length < 2) {
        sendJson(session.ws, {
          type: 'error',
          message: 'Se necesitan al menos 2 jugadores conectados.',
        });
        return;
      }
      room.members = connected;
      room.status = 'playing';
      room.game = createOnlineGame(connected, room.rules);
      scheduleTurnAutomation(room);
      broadcastRoom(room);
      broadcastGameState(room);
      return;
    }

    if (msg.type === 'return_to_room') {
      if (room.hostId !== playerId) {
        return;
      }
      clearRoomTimers(room);
      room.game = null;
      room.turnDeadlineMs = null;
      room.status = 'waiting';
      room.members = room.members.filter((m) => m.connected);
      broadcastRoom(room);
      return;
    }

    // Gameplay actions
    if (!room.game || room.game.phase !== 'playing') {
      return;
    }

    let nextGame = room.game;
    if (msg.type === 'play_card') {
      nextGame = playCard(room.game, playerId, msg.cardId, msg.chosenColor);
    } else if (msg.type === 'draw_card') {
      nextGame = drawAction(room.game, playerId);
    } else if (msg.type === 'pass_turn') {
      nextGame = passTurnAfterDraw(room.game, playerId);
    } else if (msg.type === 'call_uno') {
      nextGame = callUno(room.game, playerId);
    } else if (msg.type === 'catch_uno') {
      nextGame = catchUnoFailure(room.game, msg.targetPlayerId, playerId);
    }

    if (nextGame === room.game) {
      sendJson(session.ws, {
        type: 'error',
        message: 'Jugada no válida en este momento.',
      });
      return;
    }

    applyUpdatedGame(room, nextGame);
  };

  wss.on('connection', (ws) => {
    const session: ClientSession = { ws, playerId: null, roomCode: null };
    sessions.set(ws, session);

    ws.on('message', (data) => {
      handleMessage(session, data.toString());
    });

    ws.on('close', () => {
      leaveCurrentRoom(session);
      sessions.delete(ws);
    });
  });

  const handleUpgrade = (
    req: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ) => {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (pathname !== path) {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  };

  httpServer.on('upgrade', handleUpgrade);

  return {
    wss,
    close: () => {
      httpServer.off('upgrade', handleUpgrade);
      for (const room of rooms.values()) {
        clearRoomTimers(room);
      }
      rooms.clear();
      wss.close();
    },
  };
}
