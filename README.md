# Bingorättaren – Bingolotto Uppesittarkväll

Rätta alla lotter digitalt: en person skriver in ropade nummer, alla i rummet ser sina lotter rättas live, sorterade efter hur nära bingo de är. Krav: se [REQUIREMENTS.md](REQUIREMENTS.md).

## Kör med Docker

```sh
docker compose up -d --build     # http://localhost:8080
```

Rummen sparas som JSON-filer i volymen `bingo-data` (`/data`). Miljövariabler: `PORT` (8080), `DATA_DIR` (/data), `RETENTION_DAYS` (30 – rum utan aktivitet raderas efter så många dagar).

## Utveckling i Docker (live reload, ingen lokal Node behövs)

```sh
docker compose -f docker-compose.dev.yml up    # http://localhost:5173
```

Källkoden monteras in; klienten hot-reloadar via Vite, servern startar om via `tsx watch`. Efter ändrade beroenden: starta om containern (`npm ci` körs vid start).

## Utveckling

Kräver Node 22.

```sh
npm install
npm test               # alla enhetstester (vitest)
npm run typecheck      # tsc + svelte-check
npm run dev:server     # server på :8080 (data i ./data)
npm run dev:client     # Vite på :5173, proxar /api och /ws till :8080
npm run build && STATIC_DIR=packages/client/dist npm start
```

## Struktur

| Del | Innehåll |
| --- | --- |
| `packages/shared` | Lottformat (typer), validering (`parseLotterFile`, `validateLott`), spellogik (`evaluateGame`: ställning + "ger bingo nu"), protokolltyper |
| `packages/server` | `RoomService` (rum, ropade nummer, lotter, gallring, JSON-filer) och `startServer` (HTTP-API + WebSocket + statiska filer) |
| `packages/client` | Svelte 5-PWA. Logik i `src/lib` (inmatning, vy, anslutning med återanslutning, import), UI i `src/components` |
| `extraction/` | Prompt och JSON Schema för att göra om lottfoton till `lotter.json` med en LLM, plus exempelfil |

## Flöde

1. Fotografera lottsidorna och låt en LLM läsa dem med `extraction/PROMPT.md` → `lotter.json`.
2. Skapa ett rum, dela länk/QR med familjen.
3. Fliken **Lotter**: klistra in eller välj `lotter.json`, granska röda/streckade rutor mot papperet, spara.
4. Fliken **Spel**: välj spel 1–5 och skriv in ropade nummer. Tryck på ett ropat nummer för att ta bort det.

## API

- `POST /api/rooms` → `201 {code}`
- `GET /api/rooms/:code` → `200` / `404`
- `WS /ws?room=CODE` – servern skickar `state` vid anslutning och när lotter ändras, `game` när nummer/spel ändras, `error` till avsändaren vid avvisade kommandon. Klienten skickar `call`, `uncall`, `setGame`, `upsertLotter`, `deleteLott` (se `packages/shared/src/room.ts`).
