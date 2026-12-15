import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { attachRoomWebSocketServer } from '../roomServer';
import type { ChaosRules } from '../../src/types/game';
import type { ClientMessage, ServerMessage } from '../../src/types/multiplayer';

const DEFAULT_RULES: ChaosRules = {
  stackDraw: true,
  drawUntilPlayable: true,
  zeroSwapHands: true,
  speedMode: false,
};

interface TestClient {
  ws: WebSocket;
  messages: ServerMessage[];
  send: (msg: ClientMessage) => void;
  waitFor: <T extends ServerMessage['type']>(
    type: T,
    predicate?: (msg: Extract<ServerMessage, { type: T }>) => boolean,
  ) => Promise<Extract<ServerMessage, { type: T }>>;
  close: () => Promise<void>;
}

async function startTestServer() {
  const httpServer = createServer();
  const roomWss = attachRoomWebSocketServer(httpServer, '/ws');
  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const port = (httpServer.address() as AddressInfo).port;
  return {
    httpServer,
    port,
    stop: async () => {
      roomWss.close();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    },
  };
}

async function connectClient(port: number): Promise<TestClient> {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const messages: ServerMessage[] = [];
  const waiters: Array<(msg: ServerMessage) => void> = [];

  ws.on('message', (raw) => {
    const parsed = JSON.parse(raw.toString()) as ServerMessage;
    messages.push(parsed);
    for (let i = waiters.length - 1; i >= 0; i--) {
      waiters[i](parsed);
    }
  });

  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', (err) => reject(err));
  });

  return {
    ws,
    messages,
    send: (msg) => ws.send(JSON.stringify(msg)),
    waitFor: (type, predicate) => {
      const existing = messages.find(
        (m): m is Extract<ServerMessage, { type: typeof type }> =>
          m.type === type && (!predicate || predicate(m as never)),
      );
      if (existing) {
        return Promise.resolve(existing);
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`Timed out waiting for ${type}`));
        }, 3000);
        waiters.push((msg) => {
          if (msg.type === type && (!predicate || predicate(msg as never))) {
            clearTimeout(timer);
            resolve(msg as Extract<ServerMessage, { type: typeof type }>);
          }
        });
      });
    },
    close: () =>
      new Promise<void>((resolve) => {
        if (ws.readyState === WebSocket.CLOSED) {
          resolve();
          return;
        }
        ws.once('close', () => resolve());
        ws.close();
      }),
  };
}

describe('WebSocket Room Server', () => {
  let stopServer: (() => Promise<void>) | null = null;
  const openClients: TestClient[] = [];

  afterEach(async () => {
    for (const c of openClients) {
      await c.close();
    }
    openClients.length = 0;
    if (stopServer) {
      await stopServer();
      stopServer = null;
    }
  });

  it('creates a room, joins by code, syncs rules, masks opponent hands, and enforces turns', async () => {
    const srv = await startTestServer();
    stopServer = srv.stop;

    const host = await connectClient(srv.port);
    const guest = await connectClient(srv.port);
    openClients.push(host, guest);

    // 1. Host creates room
    host.send({ type: 'create_room', name: 'Ana', rules: DEFAULT_RULES });
    const hostJoined = await host.waitFor('room_joined');
    expect(hostJoined.room.code).toHaveLength(4);
    expect(hostJoined.room.members).toHaveLength(1);
    expect(hostJoined.room.members[0].isHost).toBe(true);

    const code = hostJoined.room.code;

    // 2. Invalid room code rejected
    guest.send({ type: 'join_room', code: 'ZZZZ', name: 'Beto' });
    const errInvalid = await guest.waitFor('error');
    expect(errInvalid.message).toContain('ZZZZ');

    // 3. Guest joins valid room
    guest.send({ type: 'join_room', code, name: 'Beto' });
    const guestJoined = await guest.waitFor('room_joined');
    expect(guestJoined.room.code).toBe(code);
    expect(guestJoined.room.members).toHaveLength(2);

    const hostUpdated = await host.waitFor(
      'room_updated',
      (m) => m.room.members.length === 2,
    );
    expect(hostUpdated.room.members[1].name).toBe('Beto');

    // 4. Host updates chaotic rules -> guest receives live update
    host.send({
      type: 'update_rules',
      rules: { ...DEFAULT_RULES, speedMode: true },
    });
    const guestRulesUpdate = await guest.waitFor(
      'room_updated',
      (m) => m.room.rules.speedMode === true,
    );
    expect(guestRulesUpdate.room.rules.speedMode).toBe(true);

    // 5. Start game -> each player sees own hand & masked opponent/drawPile
    host.send({ type: 'start_game' });
    const hostGameMsg = await host.waitFor('game_state');
    const guestGameMsg = await guest.waitFor('game_state');

    expect(hostGameMsg.state.players[0].hand[0].id).not.toMatch(/^hidden-/);
    expect(hostGameMsg.state.players[1].hand[0].id).toMatch(/^hidden-/);
    expect(hostGameMsg.state.drawPile[0].id).toMatch(/^hidden-draw-/);

    expect(guestGameMsg.state.players[1].hand[0].id).not.toMatch(/^hidden-/);
    expect(guestGameMsg.state.players[0].hand[0].id).toMatch(/^hidden-/);

    // 6. Out-of-turn action from guest is rejected
    guest.send({ type: 'draw_card' });
    const turnErr = await guest.waitFor(
      'error',
      (m) => m.message.includes('no válida'),
    );
    expect(turnErr.message).toContain('no válida');

    // 7. Reject joining an already-started room
    const latecomer = await connectClient(srv.port);
    openClients.push(latecomer);
    latecomer.send({ type: 'join_room', code, name: 'Cora' });
    const lateErr = await latecomer.waitFor('error');
    expect(lateErr.message).toContain('ya comenzó');
  });

  it('migrates host when original host disconnects in waiting room', async () => {
    const srv = await startTestServer();
    stopServer = srv.stop;

    const host = await connectClient(srv.port);
    const guest = await connectClient(srv.port);
    openClients.push(host, guest);

    host.send({ type: 'create_room', name: 'Ana', rules: DEFAULT_RULES });
    const hostJoined = await host.waitFor('room_joined');

    guest.send({ type: 'join_room', code: hostJoined.room.code, name: 'Beto' });
    const guestJoined = await guest.waitFor('room_joined');

    await host.close();

    const migrated = await guest.waitFor(
      'room_updated',
      (m) => m.room.hostId === guestJoined.playerId,
    );
    expect(migrated.room.members).toHaveLength(1);
    expect(migrated.room.members[0].isHost).toBe(true);
  });
});
