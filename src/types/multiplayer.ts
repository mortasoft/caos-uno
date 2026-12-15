import type { CardColor, ChaosRules, GameState } from './game';

export interface RoomMember {
  id: string;
  name: string;
  avatar: string;
  connected: boolean;
  isHost: boolean;
}

export interface RoomSnapshot {
  code: string;
  hostId: string;
  members: RoomMember[];
  rules: ChaosRules;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: 4;
}

export type ClientMessage =
  | { type: 'create_room'; name: string; rules: ChaosRules }
  | { type: 'join_room'; code: string; name: string }
  | { type: 'update_rules'; rules: ChaosRules }
  | { type: 'start_game' }
  | { type: 'play_card'; cardId: string; chosenColor?: CardColor }
  | { type: 'draw_card' }
  | { type: 'pass_turn' }
  | { type: 'call_uno' }
  | { type: 'catch_uno'; targetPlayerId: string }
  | { type: 'rematch' }
  | { type: 'return_to_room' }
  | { type: 'leave_room' };

export type ServerMessage =
  | { type: 'room_joined'; playerId: string; room: RoomSnapshot }
  | { type: 'room_updated'; room: RoomSnapshot }
  | { type: 'game_state'; state: GameState; turnDeadlineMs: number | null }
  | { type: 'error'; message: string }
  | { type: 'room_closed'; reason: string };
