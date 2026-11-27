<script lang="ts">
  import { normalizeRoomCode } from '@bingo/shared';
  import { saveName, saveRoom, savedName, savedRoom } from '../lib/storage';

  let { initialCode, onEnter }: { initialCode: string; onEnter: (code: string, name: string) => void } = $props();

  let name = $state(savedName());
  // svelte-ignore state_referenced_locally -- only the initial value is wanted
  let code = $state(initialCode || savedRoom());
  let error = $state('');
  let busy = $state(false);

  const nameOk = $derived(name.trim().length > 0);

  function go(roomCode: string) {
    saveName(name);
    saveRoom(roomCode);
    onEnter(roomCode, name.trim());
  }

  async function create() {
    if (!nameOk) return void (error = 'Skriv ditt namn först');
    busy = true;
    error = '';
    try {
      const res = await fetch('/api/rooms', { method: 'POST' });
      if (!res.ok) throw new Error();
      go(((await res.json()) as { code: string }).code);
    } catch {
      error = 'Kunde inte skapa rum – är servern igång?';
    } finally {
      busy = false;
    }
  }

  async function join(e: SubmitEvent) {
    e.preventDefault();
    if (!nameOk) return void (error = 'Skriv ditt namn först');
    const normalized = normalizeRoomCode(code);
    if (!normalized) return void (error = 'Skriv rumskoden');
    busy = true;
    error = '';
    try {
      const res = await fetch(`/api/rooms/${normalized}`);
      if (res.status === 404) error = `Rummet ${normalized} finns inte`;
      else if (!res.ok) throw new Error();
      else go(normalized);
    } catch {
      error = 'Kunde inte nå servern';
    } finally {
      busy = false;
    }
  }
</script>

<header class="hero">
  <img src="/icon.svg" alt="" width="56" height="56" />
  <div>
    <h1>Bingorättaren</h1>
    <p class="muted">Rätta alla lotter på Uppesittarkvällen – skriv bara numret.</p>
  </div>
</header>

<section class="card">
  <label for="name"><strong>Ditt namn</strong></label>
  <input id="name" bind:value={name} placeholder="t.ex. Anna" autocomplete="given-name" />
  <p class="muted small">Används för att visa "mina lotter".</p>
</section>

<section class="card">
  <h2>Gå med i ett rum</h2>
  <form class="row" onsubmit={join}>
    <input class="grow code" bind:value={code} placeholder="Rumskod" autocapitalize="characters" autocomplete="off" />
    <button class="primary" disabled={busy}>Gå med</button>
  </form>
</section>

<section class="card">
  <h2>Eller skapa ett nytt rum</h2>
  <p class="muted small">Dela sedan länken eller QR-koden med resten av familjen.</p>
  <button onclick={create} disabled={busy}>Skapa rum</button>
</section>

{#if error}<p class="error" role="alert">{error}</p>{/if}

<p class="small muted disclaimer">Fristående hjälpmedel för att rätta egna lotter – inte kopplat till Folkspel eller BingoLotto.</p>

<style>
  .hero {
    display: flex;
    gap: 12px;
    align-items: center;
    margin: 8px 0 16px;
    padding: 16px;
    border-radius: var(--radius);
    background: linear-gradient(135deg, #4a0d70, #873b96);
    color: #fff;
  }
  .hero .muted {
    color: #f7efffcc;
  }
  .disclaimer {
    text-align: center;
    margin-top: 24px;
  }
  .hero p {
    margin: 0;
  }
  .code {
    text-transform: uppercase;
    letter-spacing: 0.15em;
    font-weight: 600;
  }
</style>
