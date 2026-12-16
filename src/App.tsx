import { useCallback, useEffect, useRef, useState } from 'react';
import { ColorPickerModal } from './components/ColorPickerModal';
import { GameBoard } from './components/GameBoard';
import { LobbyScreen } from './components/LobbyScreen';
import { RoomLobbyScreen } from './components/RoomLobbyScreen';
import { RulesGuideModal } from './components/RulesGuideModal';
import { VictoryModal } from './components/VictoryModal';
import { chooseBotAction, shouldBotRememberUno } from './engine/ai';
import {
  callUno,
  catchUnoFailure,
  createGame,
  drawAction,
  handleSpeedTimeout,
  passTurnAfterDraw,
  playCard,
  togglePause,
} from './engine/gameEngine';
import { useMultiplayerRoom } from './hooks/useMultiplayerRoom';
import type { Card, CardColor, GameState, LobbyConfig } from './types/game';
import { sound } from './utils/sound';
import {
  loadVisualPrefs,
  saveVisualPrefs,
  type VisualPrefs,
} from './utils/visualPrefs';

const TURN_LIMIT_MS = 7000;

function readInitialRoomCode(): string {
  if (typeof window === 'undefined') return '';
  const code = new URLSearchParams(window.location.search).get('sala') ?? '';
  return code.trim().toUpperCase().slice(0, 4);
}

const INITIAL_ROOM_CODE = readInitialRoomCode();

const DEFAULT_LOBBY: LobbyConfig = {
  mode: INITIAL_ROOM_CODE ? 'online' : 'ai',
  playerCount: 4,
  playerNames: ['Tú', 'Jugador 2', 'Jugador 3', 'Jugador 4'],
  aiDifficulty: 'chaotic',
  rules: {
    stackDraw: true,
    drawUntilPlayable: true,
    zeroSwapHands: true,
    speedMode: false,
  },
};

export function App() {
  const [config, setConfig] = useState<LobbyConfig>(DEFAULT_LOBBY);
  const [visualPrefs, setVisualPrefs] = useState<VisualPrefs>(() => loadVisualPrefs());
  const [localGame, setLocalGame] = useState<GameState | null>(null);
  const [pendingWildCard, setPendingWildCard] = useState<Card | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [muted, setMuted] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(TURN_LIMIT_MS);
  const lastSoundEventId = useRef<number | null>(null);

  useEffect(() => {
    saveVisualPrefs(visualPrefs);
    document.documentElement.dataset.theme = visualPrefs.tableTheme;
    document.documentElement.dataset.colorblind = visualPrefs.colorblindMode ? 'true' : 'false';
  }, [visualPrefs]);

  const mp = useMultiplayerRoom();
  const isOnlineActive = Boolean(mp.room && mp.onlineGame);
  const activeGame = isOnlineActive ? mp.onlineGame : localGame;

  const startLocalGame = useCallback(() => {
    setPendingWildCard(null);
    setShowRulesModal(false);
    setTimeLeftMs(TURN_LIMIT_MS);
    setLocalGame(createGame(config));
  }, [config]);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    sound.setMuted(next);
  };

  // Play sound effects on new game events (local & online)
  useEffect(() => {
    if (!activeGame?.lastEvent) return;
    if (lastSoundEventId.current === activeGame.lastEvent.id) return;
    lastSoundEventId.current = activeGame.lastEvent.id;

    switch (activeGame.lastEvent.type) {
      case 'win':
        sound.winFanfare();
        break;
      case 'stack':
        sound.stackChaos();
        break;
      case 'swap':
        sound.swapHands();
        break;
      case 'uno':
        sound.unoCall();
        break;
      case 'draw':
      case 'timeout':
      case 'catch':
        sound.drawCard();
        break;
      default:
        sound.playCard();
        break;
    }
  }, [activeGame?.lastEvent]);

  // Cancel open wild color picker if turn changes
  useEffect(() => {
    setPendingWildCard(null);
  }, [activeGame?.turnId, activeGame?.phase]);

  // Reset local speed timer on each new turn
  useEffect(() => {
    if (!localGame || isOnlineActive) return;
    setTimeLeftMs(TURN_LIMIT_MS);
  }, [localGame?.turnId, localGame?.phase, isOnlineActive]);

  // Local Speed Mode countdown
  useEffect(() => {
    if (
      isOnlineActive ||
      !localGame ||
      !localGame.rules.speedMode ||
      localGame.phase !== 'playing' ||
      localGame.paused
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      setTimeLeftMs((prev) => {
        const next = prev - 100;
        if (next === 3000 || next === 2000 || next === 1000) {
          sound.tickUrgent();
        }
        if (next <= 0) {
          setPendingWildCard(null);
          setLocalGame((curr) => (curr ? handleSpeedTimeout(curr) : curr));
          return TURN_LIMIT_MS;
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, [
    isOnlineActive,
    localGame?.rules.speedMode,
    localGame?.phase,
    localGame?.paused,
    localGame?.turnId,
  ]);

  // Online Speed Mode synced countdown from server turnDeadlineMs
  useEffect(() => {
    if (
      !isOnlineActive ||
      !mp.onlineGame?.rules.speedMode ||
      mp.onlineGame.phase !== 'playing' ||
      !mp.turnDeadlineMs
    ) {
      return;
    }

    const updateFromDeadline = () => {
      const remaining = Math.max(0, (mp.turnDeadlineMs ?? 0) - Date.now());
      setTimeLeftMs(remaining);
    };

    updateFromDeadline();
    const interval = window.setInterval(updateFromDeadline, 100);
    return () => window.clearInterval(interval);
  }, [
    isOnlineActive,
    mp.onlineGame?.rules.speedMode,
    mp.onlineGame?.phase,
    mp.turnDeadlineMs,
  ]);

  // Bot turn scheduler (local AI mode only)
  useEffect(() => {
    if (isOnlineActive || !localGame || localGame.phase !== 'playing' || localGame.paused) {
      return;
    }
    const current = localGame.players[localGame.currentPlayerIndex];
    if (!current?.isBot) return;

    const minDelay = localGame.rules.speedMode ? 550 : 950;
    const span = localGame.rules.speedMode ? 300 : 400;
    const delay = minDelay + Math.floor(Math.random() * span);

    const timer = window.setTimeout(() => {
      setLocalGame((curr) => {
        if (!curr || curr.phase !== 'playing' || curr.paused) return curr;
        const bot = curr.players[curr.currentPlayerIndex];
        if (!bot?.isBot) return curr;

        const decision = chooseBotAction(curr);
        if (decision.type === 'play') {
          let nextState = playCard(
            curr,
            bot.id,
            decision.cardId,
            decision.chosenColor,
          );
          const updatedBot = nextState.players.find((p) => p.id === bot.id);
          if (
            updatedBot &&
            updatedBot.hand.length === 1 &&
            !updatedBot.calledUno &&
            nextState.phase !== 'finished' &&
            shouldBotRememberUno(nextState.aiDifficulty)
          ) {
            nextState = callUno(nextState, bot.id);
          }
          return nextState;
        }
        if (decision.type === 'pass') {
          return passTurnAfterDraw(curr, bot.id);
        }
        return drawAction(curr, bot.id);
      });
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    isOnlineActive,
    localGame?.phase,
    localGame?.paused,
    localGame?.turnId,
    localGame?.currentPlayerIndex,
    localGame?.drawnPlayableCardId,
  ]);

  // Bots occasionally catch a human who forgot to press ¡UNO! after ~2s (local AI mode)
  useEffect(() => {
    if (isOnlineActive || !localGame || localGame.phase !== 'playing' || localGame.paused) {
      return;
    }
    const vulnerable = localGame.players.find(
      (p) => !p.isBot && p.hand.length === 1 && !p.calledUno,
    );
    if (!vulnerable) return;

    const botCatcher = localGame.players.find((p) => p.isBot);
    if (!botCatcher) return;

    const timer = window.setTimeout(() => {
      setLocalGame((curr) => {
        if (!curr || curr.phase !== 'playing' || curr.paused) return curr;
        return catchUnoFailure(curr, vulnerable.id, botCatcher.id);
      });
    }, 2000);

    return () => window.clearTimeout(timer);
  }, [isOnlineActive, localGame?.players, localGame?.phase, localGame?.paused]);

  const handlePlayCardClick = (card: Card) => {
    if (!activeGame || activeGame.phase !== 'playing' || activeGame.paused) return;
    const current = activeGame.players[activeGame.currentPlayerIndex];
    if (!current || current.isBot) return;
    if (isOnlineActive && current.id !== mp.playerId) return;

    if (card.color === 'wild') {
      setPendingWildCard(card);
      return;
    }

    if (isOnlineActive) {
      mp.playCard(card.id);
    } else {
      setLocalGame((curr) => (curr ? playCard(curr, current.id, card.id) : curr));
    }
  };

  const handleWildColorSelect = (color: CardColor) => {
    if (!activeGame || !pendingWildCard) return;
    const current = activeGame.players[activeGame.currentPlayerIndex];
    const cardId = pendingWildCard.id;
    setPendingWildCard(null);
    if (!current) return;

    if (isOnlineActive) {
      mp.playCard(cardId, color);
    } else {
      setLocalGame((curr) => (curr ? playCard(curr, current.id, cardId, color) : curr));
    }
  };

  const handleDrawClick = () => {
    if (!activeGame || activeGame.phase !== 'playing' || activeGame.paused) return;
    const current = activeGame.players[activeGame.currentPlayerIndex];
    if (!current || current.isBot) return;
    if (isOnlineActive) {
      if (current.id !== mp.playerId) return;
      mp.drawCard();
    } else {
      setLocalGame((curr) => (curr ? drawAction(curr, current.id) : curr));
    }
  };

  const handlePassClick = () => {
    if (!activeGame || activeGame.phase !== 'playing' || activeGame.paused) return;
    const current = activeGame.players[activeGame.currentPlayerIndex];
    if (!current || current.isBot) return;
    if (isOnlineActive) {
      if (current.id !== mp.playerId) return;
      mp.passTurn();
    } else {
      setLocalGame((curr) => (curr ? passTurnAfterDraw(curr, current.id) : curr));
    }
  };

  // Online Waiting Room
  if (mp.room && mp.playerId && mp.room.status === 'waiting') {
    return (
      <RoomLobbyScreen
        room={mp.room}
        playerId={mp.playerId}
        error={mp.error}
        onUpdateRules={mp.updateRules}
        onStartGame={mp.startGame}
        onLeave={mp.leaveRoom}
      />
    );
  }

  // Active Game (Online or Local AI)
  if (activeGame) {
    const isHost = Boolean(mp.room && mp.playerId && mp.room.hostId === mp.playerId);

    return (
      <>
        <GameBoard
          state={activeGame}
          viewerPlayerId={isOnlineActive ? mp.playerId : null}
          isOnline={isOnlineActive}
          roomCode={isOnlineActive ? mp.room?.code : undefined}
          timeLeftMs={timeLeftMs}
          maxTurnMs={TURN_LIMIT_MS}
          muted={muted}
          visualPrefs={visualPrefs}
          onChangeVisualPrefs={setVisualPrefs}
          onToggleMute={handleToggleMute}
          onTogglePause={() =>
            setLocalGame((curr) => (curr ? togglePause(curr) : curr))
          }
          onOpenRules={() => setShowRulesModal(true)}
          onBackToLobby={() => {
            setPendingWildCard(null);
            if (isOnlineActive) {
              mp.leaveRoom();
            } else {
              setLocalGame(null);
            }
          }}
          onPlayCard={handlePlayCardClick}
          onDraw={handleDrawClick}
          onPassTurn={handlePassClick}
          onCallUno={(playerId) => {
            if (isOnlineActive) {
              mp.callUno();
            } else {
              setLocalGame((curr) => (curr ? callUno(curr, playerId) : curr));
            }
          }}
          onCatchUno={(targetId, catcherId) => {
            if (isOnlineActive) {
              mp.catchUno(targetId);
            } else {
              setLocalGame((curr) =>
                curr ? catchUnoFailure(curr, targetId, catcherId) : curr,
              );
            }
          }}
        />

        {pendingWildCard && (
          <ColorPickerModal
            colorblindMode={visualPrefs.colorblindMode}
            onSelect={handleWildColorSelect}
            onCancel={() => setPendingWildCard(null)}
          />
        )}

        {showRulesModal && (
          <RulesGuideModal
            rules={activeGame.rules}
            onClose={() => setShowRulesModal(false)}
          />
        )}

        {activeGame.phase === 'finished' && (
          <VictoryModal
            state={activeGame}
            canRematch={isOnlineActive ? isHost : true}
            lobbyLabel={isOnlineActive ? (isHost ? 'Sala' : 'Salir') : 'Lobby'}
            onRematch={isOnlineActive ? mp.rematch : startLocalGame}
            onBackToLobby={() => {
              if (isOnlineActive) {
                if (isHost) {
                  mp.returnToRoom();
                } else {
                  mp.leaveRoom();
                }
              } else {
                setLocalGame(null);
              }
            }}
          />
        )}
      </>
    );
  }

  return (
    <LobbyScreen
      config={config}
      visualPrefs={visualPrefs}
      initialRoomCode={INITIAL_ROOM_CODE}
      onlineError={mp.error}
      isConnecting={mp.connectionStatus === 'connecting'}
      onChange={setConfig}
      onChangeVisualPrefs={setVisualPrefs}
      onStart={startLocalGame}
      onCreateRoom={() => mp.createRoom(config.playerNames[0] ?? 'Anfitrión', config.rules)}
      onJoinRoom={(code) => mp.joinRoom(code, config.playerNames[0] ?? 'Jugador')}
      onClearError={mp.clearError}
    />
  );
}

export default App;
