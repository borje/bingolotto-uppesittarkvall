# Requirements — Bingolotto Uppesittarkväll helper

Status: v3 (2026-11-26). All requirements confirmed by the user; only the paper-lott layout (section 8) is open.

## 1. Purpose

Marking 8+ paper lotter by hand during Bingolotto Uppesittarkväll is slow and error-prone. The app replaces pen marking: someone types each called number once, and every lott in the room is checked automatically and sorted by how close it is to bingo.

## 2. Domain (game rules)

Source: [folkspel.se FAQ](https://www.folkspel.se/bingolotto/faq/), [Uppesittarkväll](https://www.folkspel.se/bingolotto/uppesittarkvall/), plus the user's own lott.

- Uppesittarkväll has **5 games** ("Ettans bingo" … "Femmans bingo").
- One **lott** has **5 brickor**, one per game. In game N only bricka N is marked.
- One **bricka** = 3 stacked 5×5 blocks = **15 rows × 5 columns**, containing **every number 1–75 exactly once**.
  - Columns: B = 1–15, I = 16–30, N = 31–45, G = 46–60, O = 61–75. No free square.
- **Win condition:** all 5 numbers on one horizontal row called ("Fem nummer på en och samma vågräta rad ger dig bingo"). No diagonals, columns or full house.
- No prizes are printed on the rows of the Uppesittarkväll lott (folkspel.se's FAQ mentions per-row prizes, but that applies to the regular weekly lott, not this one). A lott can win more than once — after a bingo the bricka keeps playing.
- **Physical layout:** the lott consists of 5 tall pages, one bricka (15×5) per page; laid side by side they form the complete lott. During play only one page per lott is relevant.
- Consequence: every called number lands on exactly one square of every bricka in the current game — what differs between brickor is only which row it lands in.

## 3. Architecture overview

Three decoupled parts, connected by a **lott JSON contract**:

```
 photos ──► [A] LLM + prompt   ──► lotter.json ──► [B] Web app (Svelte PWA)
                (no code)                               │ import / view / enter numbers
                                                        ▼
                                                   [C] Room server (Node, Docker)
                                                        rooms + lotter + called numbers
                                                        saved as JSON files on a volume
```

- **[A] Extraction prompt** — not code. A well-written prompt (plus the JSON schema) kept in the repo; the user gives it and the photos to an LLM with vision (e.g. a Claude session), which returns lotter.json.
- **[B] Web app** — mobile web/PWA in Svelte. Imports lotter into a room, shows all lotter in the room, enters called numbers.
- **[C] Room server** — Node + WebSocket. Source of truth for rooms, lotter and called numbers; pushes updates live; persists to disk.

Photos never reach the room server — only the extracted numbers.

## 4. Functional requirements — Prio 1

### 4.1 Lott data contract (JSON)
- FR-1 A versioned JSON schema describes one or more lotter: per lott the serie-/lottnummer printed on the lott (identifies the lott), a label (e.g. owner name or "Mormors lott 3"), optional owner, optional multiplier (X1/X2/X3), and 5 brickor each with 15 rows × 5 numbers.
- FR-1a The contract is `extraction/lotter.schema.json` (schemaVersion 1); `extraction/example-lotter.json` holds 10 generated, valid lotter for development and testing.
- FR-1b The serie-/lottnummer is the lott's identity: importing a lott whose number already exists in the room updates/replaces it instead of creating a duplicate.
- FR-2 The schema must not contain the kontrollruta/QR code (it is what pays out money).
- FR-3 A validator checks every bricka: 75 cells, each number 1–75 exactly once, every number in the right column range. Errors point to the exact bricka/row/column.
- FR-4 Schema, validator and bingo logic are a shared TypeScript module used by client and server. The schema is also published as a JSON Schema file for the extraction prompt.

### 4.2 Extraction prompt [A]
- FR-5 The extraction step is an LLM with a good prompt — no extraction code. Deliverable: a prompt file in the repo (e.g. `extraction/PROMPT.md`) + the JSON Schema, to be used with any vision-capable LLM session (e.g. Claude) together with the photos.
- FR-6 The prompt explains the lott: each page carries the serie-/lottnummer, its game (e.g. "Ettans bingo") and one 15×5 bricka with B-I-N-G-O column ranges. A photo may contain one or several pages, in any order.
- FR-7 The prompt instructs the LLM to group pages into lotter by serie-/lottnummer, place each bricka by its game number, output only JSON per the schema, mark unreadable cells as unknown (null) rather than guess, and leave out the kontrollruta. A lott with missing pages is still output; the missing brickor are marked missing and shown as such in the app.
- FR-8 Photos only go to the LLM session; the app never sees them. The user keeps the originals on their phone.
- FR-8b Correctness is ensured by the app's validator on import (FR-3, FR-10), not by the LLM.

### 4.3 Import, review & editing in the web app [B]
- FR-9 Import lotter.json into the current room by file pick or paste.
- FR-10 Validate on import. Show a review screen that highlights invalid/suspect cells and lets the user correct them before saving.
- FR-11 Add, edit, rename and delete lotter manually.
- FR-12 Lotter are stored in the room on the server (unencrypted). The browser stores nothing locally except possibly the room code/name for convenience.

### 4.4 Rooms & sharing [B]+[C]
- FR-13 Anyone can create a room and gets a short room code (+ QR/link to join).
- FR-14 Join with room code and a display name only. No accounts, no login. The room code is the only protection.
- FR-15 Everyone in the room sees all lotter in the room. Opening the room on another device (phone, tablet, TV) shows the same lotter.
- FR-16 Each lott has an owner (name). Default view shows everyone's lotter; a quick toggle shows only "mina lotter" (owner = the display name I joined with).

### 4.5 Called numbers [B]+[C]
- FR-17 Anyone in the room can enter called numbers.
- FR-18 Room state = current game (1–5) + called numbers per game. All devices update live (WebSocket).
- FR-19 Entering a number: type the number (1–75) only; the letter is derived. Reject out-of-range and already-called numbers.
- FR-20 Undo/remove a wrongly entered number.
- FR-21 Switch current game (1–5). Called numbers are kept per game.
- FR-22 A device that reconnects or joins late gets the full room state.

### 4.6 Checking & display during a game [B]
- FR-23 For the current game, mark called numbers on bricka N of every lott in the room.
- FR-24 **Sort by closest to bingo:** order lotter by fewest numbers missing on their best row; show e.g. "1 kvar".
- FR-25 **Numbers to watch:** list the numbers that would give bingo right now, and how many rows/lotter each one would complete.
- FR-26 Signal a bingo clearly: highlight the lott and row, vibration/sound. A won row stays marked; the bricka keeps playing.
- FR-27 Show a lott's bricka as a grid that looks like the paper one, so it can be compared with the paper lott when claiming a win.
- FR-28 Show the called numbers in the current game as a chronological list, newest first, with letter (e.g. "G 52").

## 5. Non-functional requirements — Prio 1

- NFR-1 Tech stack: TypeScript everywhere. Node server with WebSocket, Svelte client built with Vite, shared TS module for schema/logic.
- NFR-2 Room server runs as a **single Docker container** that also serves the built client (docker-compose example included).
- NFR-3 Persistence: one JSON file per room on a Docker volume (e.g. `/data/rooms/<code>.json`), written on every change. Survives restart. No database.
- NFR-4 Retention: rooms are deleted automatically after N days without activity; N configurable via env var, default 30.
- NFR-5 Mobile-first, installable as a PWA; works on iOS Safari and Android Chrome.
- NFR-6 UI language: Swedish.
- NFR-7 Capacity: one household, 2–10 devices per room, ~20–50 lotter per room.
- NFR-8 Responsiveness: a called number shows up checked on all devices within ~1 s.
- NFR-9 Server is the only source of truth; the client keeps no local copy. If the connection drops, the client shows "återansluter…" and reloads full room state on reconnect.

## 6. Prio 2 — public hosting

- P2-1 Public hosting on the internet.
- P2-2 **Privacy conflict:** prio 1 stores lotter unencrypted on the server. For public hosting, choose one of:
  - end-to-end encryption: key in the join link fragment (`#key=…`, never sent to the server), lotter encrypted on the device, server stores only ciphertext; or
  - lotter stay on the device and only called numbers are shared.
- P2-3 Extraction inside the app for users without their own LLM tool. Options:
  - in-browser OCR (e.g. Tesseract.js) + the strong validation in FR-3 (photos stay on the device), or
  - a server-side extraction endpoint calling an LLM (costs money, photos leave the device, needs abuse limits).
- P2-4 Rate limiting and abuse protection on room creation and number entry; hard-to-guess room codes.
- P2-5 Optional host secret: only the room creator can enter numbers.
- P2-6 Shorter retention and a privacy notice; no tracking.

## 7. Out of scope (for now)

- Prize/payout calculation (incl. X2/X3).
- Serie-/lottnummer draws and call-in competitions.
- Automatic reading of called numbers from TV/stream.
- Claiming wins or any integration with Folkspel (their official checking uses the QR code and BankID).
- Offline mode.

## 8. Open questions

1. Add a sample photo of a lott page to `docs/` when available, to tune and test the extraction prompt (where exactly the serie-/lottnummer and game label sit on the page). The kontrollruta is not needed.
