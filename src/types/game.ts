export type CardColor = 'red' | 'blue' | 'green' | 'yellow';
export type WildColor = CardColor | 'wild';

export type CardValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export interface Card {
  id: string;
  color: WildColor;
  value: CardValue;
  angle: number;
}

export interface ChaosRules {
  stackDraw: boolean;
  drawUntilPlayable: boolean;
  zeroSwapHands: boolean;
  speedMode: boolean;
}

export type GameMode = 'ai' | 'online';
export type AIDifficulty = 'normal' | 'chaotic';

export interface LobbyConfig {
  mode: GameMode;
  playerCount: 2 | 3 | 4;
  playerNames: string[];
  aiDifficulty: AIDifficulty;
  rules: ChaosRules;
}

export interface Player {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  hand: Card[];
  calledUno: boolean;
}

export type GameEventType =
  | 'play'
  | 'draw'
  | 'stack'
  | 'swap'
  | 'skip'
  | 'reverse'
  | 'uno'
  | 'catch'
  | 'timeout'
  | 'win';

export interface GameEvent {
  id: number;
  type: GameEventType;
  message: string;
  accentColor?: CardColor;
}

export interface GameStats {
  turnsPlayed: number;
  cardsDrawnTotal: number;
  maxStackChain: number;
  handSwaps: number;
  unoCalls: number;
  timeouts: number;
}

export interface GameState {
  phase: 'playing' | 'finished';
  players: Player[];
  currentPlayerIndex: number;
  direction: 1 | -1;
  drawPile: Card[];
  discardPile: Card[];
  activeColor: CardColor;
  pendingDraw: number;
  pendingDrawSource: 'draw2' | 'wild4' | null;
  drawnPlayableCardId: string | null;
  rules: ChaosRules;
  mode: GameMode;
  aiDifficulty: AIDifficulty;
  winnerId: string | null;
  lastEvent: GameEvent | null;
  turnId: number;
  paused: boolean;
  stats: GameStats;
}
