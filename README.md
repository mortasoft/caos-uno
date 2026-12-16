# CAOS UNO

Juego de cartas rápido inspirado en UNO con **reglas caóticas activables en el lobby**, estética de mesa de fieltro (*Neo-Arcade Velvet Tabletop*) y soporte adaptable para móviles, tablets y escritorio.

## Reglas Caóticas Opcionales

- **Acumular +2 / +4**: encadena `+2` sobre `+2` (o `+4`) y `+4` sobre `+4`. Quien no pueda responder se lleva todo el pozo acumulado.
- **Robar hasta poder jugar**: si no tienes carta válida, robas automáticamente del mazo hasta encontrar una jugable.
- **Cambio de mano con el 0**: cada vez que alguien juega un `0`, todas las manos rotan en el sentido actual de juego (salvo si es tu última carta).
- **Modo Velocidad (7s)**: 7 segundos por turno con reloj sincronizado y penalización automática si se agota el tiempo.

## Modos de Juego

- **vs IA**: partidas rápidas contra 1–3 bots en dificultad `Normal` o `Caótica`.
- **Multijugador (WebSockets)**: crea salas con código de 4 caracteres o comparte el enlace directo (`?sala=CÓDIGO`) para jugar en tiempo real desde varios dispositivos.

## Comandos

```bash
npm install      # Instalar dependencias
npm run dev      # Servidor de desarrollo (React + WebSocket /ws)
npm test         # Pruebas unitarias y de integración WebSocket
npm run build    # Compilar TypeScript y generar dist/
npm start        # Servidor de producción (dist/ + /ws)
```

## 🐳 Docker y Docker Compose

### Desarrollo con hot reload (Vite en `http://localhost:5180`)
```bash
cp .env.example .env
docker compose -f docker-compose.dev.yml up --build
```

### Producción (build en `dist/` servido por `server/index.ts`)
```bash
cp .env.example .env
docker compose up -d --build
```
Accede a `http://localhost:3001` (`APP_PORT` en `.env`). El contenedor sirve el frontend y el WebSocket `/ws`.

### Producción detrás de Reverse Proxy (Nginx Proxy Manager)
`docker-compose.prod.yml` expone el servicio en el puerto interno `3001` dentro de la red externa `npm-network`:
```bash
docker network inspect npm-network >/dev/null 2>&1 || docker network create npm-network
docker compose -f docker-compose.prod.yml up -d --build
```
En Nginx Proxy Manager, apunta al host `caos-uno` puerto `3001` y activa **Websockets Support**.
