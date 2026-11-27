<script lang="ts">
  import { GAMES, type ClientMessage, type Lott, type RoomState } from '@bingo/shared';
  import LottEditor from './LottEditor.svelte';
  import PromptCopy from './PromptCopy.svelte';
  import { readLotterText } from '../lib/importing';

  let { room, me, send }: { room: RoomState; me: string; send: (m: ClientMessage) => void } = $props();

  let text = $state('');
  // svelte-ignore state_referenced_locally -- default owner starts as my name
  let owner = $state(me);
  let readError = $state('');
  /** Lotter being reviewed/edited before they are saved to the room. */
  let draft = $state<Lott[] | null>(null);

  function read() {
    const result = readLotterText(text, owner);
    if (!result.ok) {
      readError = result.message;
      return;
    }
    readError = '';
    draft = result.lotter;
  }

  async function pickFile(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    text = await file.text();
    read();
  }

  function newLott() {
    draft = [
      {
        serial: '',
        owner: me,
        brickor: GAMES.map((game) => ({ game, rows: Array.from({ length: 15 }, () => [null, null, null, null, null]) })),
      },
    ];
  }

  function save(lotter: Lott[]) {
    send({ type: 'upsertLotter', lotter });
    draft = null;
    text = '';
  }

  function remove(l: Lott) {
    if (confirm(`Ta bort lott ${l.label ?? l.serial}?`)) send({ type: 'deleteLott', serial: l.serial });
  }

  function rename(l: Lott) {
    const label = prompt('Namn på lotten', l.label ?? '');
    if (label === null) return;
    const owner = prompt('Ägare', l.owner ?? '');
    if (owner === null) return;
    const { label: _l, owner: _o, ...rest } = l;
    send({ type: 'upsertLotter', lotter: [{ ...rest, ...(label.trim() ? { label: label.trim() } : {}), ...(owner.trim() ? { owner: owner.trim() } : {}) }] });
  }
</script>

{#if draft}
  <LottEditor lotter={draft} existing={room.lotter.map((l) => l.serial)} onSave={save} onCancel={() => (draft = null)} />
{:else}
  <PromptCopy {owner} />

  <section class="card">
    <h2>Lägg till lotter</h2>
    <p class="small muted">
      Klistra in JSON-svaret från fotoläsningen eller välj en fil. Lotter med samma serie-/lottnummer ersätts.
    </p>
    <label class="small" for="owner">Ägare för lotter utan ägare</label>
    <input id="owner" bind:value={owner} />
    <textarea bind:value={text} rows="5" placeholder={'{"schemaVersion":1,"lotter":[…]}'} aria-label="Lotter som JSON"></textarea>
    {#if readError}<p class="error" role="alert">{readError}</p>{/if}
    <div class="row">
      <button class="primary" onclick={read} disabled={!text.trim()}>Läs in och granska</button>
      <label class="file">
        Välj fil…
        <input type="file" accept=".json,application/json,text/plain" onchange={pickFile} />
      </label>
      <button onclick={newLott}>Skriv in en lott för hand</button>
    </div>
  </section>

  <h2>Lotter i rummet ({room.lotter.length})</h2>
  {#each room.lotter as l (l.serial)}
    <article class="card row">
      <div class="grow">
        <strong>{l.label ?? l.serial}</strong>
        {#if l.multiplier && l.multiplier > 1}<span class="chip small">X{l.multiplier}</span>{/if}
        <div class="small muted">
          {l.owner ?? 'ingen ägare'} · {l.serial} · spel {l.brickor.map((b) => b.game).sort().join(', ')}
        </div>
      </div>
      <button onclick={() => rename(l)}>Ändra namn</button>
      <button onclick={() => (draft = [structuredClone($state.snapshot(l))])}>Rätta siffror</button>
      <button class="danger" onclick={() => remove(l)}>Ta bort</button>
    </article>
  {:else}
    <p class="muted">Inga lotter än.</p>
  {/each}
{/if}

<style>
  textarea {
    margin: 8px 0;
    font-family: ui-monospace, monospace;
    font-size: 0.85rem;
  }
  #owner {
    margin-bottom: 4px;
  }
  .file {
    position: relative;
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 8px 14px;
    cursor: pointer;
    background: var(--surface);
  }
  .file input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
</style>
