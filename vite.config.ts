import type { Server as HttpServer } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { attachRoomWebSocketServer } from './server/roomServer';

function unoWebSocketPlugin(): Plugin {
  return {
    name: 'caos-uno-ws',
    configureServer(server) {
      if (!server.httpServer) return;
      attachRoomWebSocketServer(server.httpServer as HttpServer, '/ws');
    },
  };
}

export default defineConfig({
  plugins: [react(), unoWebSocketPlugin()],
  server: {
    host: true,
  },
});
