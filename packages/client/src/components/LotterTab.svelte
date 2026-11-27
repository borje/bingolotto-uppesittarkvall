<script lang="ts">
  import { GAMES, type ClientMessage, type Lott, type RoomState } from '@bingo/shared';
  import LottEditor from './LottEditor.svelte';
  import LottView from './LottView.svelte';
  import { buildLottPages } from '../lib/lottpages';
  import PromptCopy from './PromptCopy.svelte';
  import { readLotterText } from '../lib/importing';

  let { room, me, send }: { room: RoomState; me: string; send: (m: ClientMessage) => void } = $props();

  let text = $state('');
  let readError = $state('');
  /** Lotter being reviewed/edited before they are saved to the room. */
  let draft = $state<Lott[] | null>(null);
  /** Heading for the editor; defaults to "Granska …" for imported lotter. */
  let draftTitle = $state<string | undefined>();
  /** Serial of the saved lott being edited, so a changed serial moves it instead of adding a copy. */
  let editingSerial = $state<string | undefined>();
  /** Serial of the lott shown in the full-page view. */
  let openSerial = $state<string | null>(null);
  const openLott = $derived(room.lotter.find((l) => l.serial === openSerial));

  function read() {
    const result = readLotterText(text, me);
    if (!result.ok) {
      readError = result.message;
      return;
    }
    readError = '';
    draftTitle = undefined;
    editingSerial = undefined;
    draft = result.lotter;
  }

  async function pickFile(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    text = await file.text();
    read();
  }

  function newLott() {
    draftTitle = 'Ny lott';
    editingSerial = undefined;
    draft = [
      {
        serial: '',
        owner: me,
        brickor: GAMES.map((game) => ({ game, rows: Array.from({ length: 15 }, () => [null, null, null, null, null]) })),
      },
    ];
  }

  function save(lotter: Lott[]) {
    send({ type: 'upsertLotter', lotter, ...(editingSerial !== undefined ? { replaces: editingSerial } : {}) });
    // stay on the edited lott, also when its serial changed
    if (editingSerial !== undefined) openSerial = lotter[0]?.serial ?? null;
    draft = null;
    text = '';
  }

  function remove(l: Lott) {
    if (!confirm(`Ta bort lott ${l.label ?? l.serial}?`)) return;
    send({ type: 'deleteLott', serial: l.serial });
    openSerial = null;
  }
</script>

{#if draft}
  <LottEditor lotter={draft} title={draftTitle} existing={room.lotter.map((l) => l.serial).filter((s) => s !== editingSerial)} onSave={save} onCancel={() => (draft = null)} />
{:else if openLott}
  <LottView
    lott={openLott}
    game={room.game}
    onClose={() => (openSerial = null)}
    onEdit={() => {
      draftTitle = 'Redigera lott';
      editingSerial = openLott.serial;
      draft = [structuredClone($state.snapshot(openLott))];
    }}
    onDelete={() => remove(openLott)}
  />
{:else}
  <h2>Lotter i rummet ({room.lotter.length})</h2>
  {#each room.lotter as l (l.serial)}
    {@const pages = buildLottPages(l, room.game)}
    <button class="card lott" onclick={() => (openSerial = l.serial)}>
      <div class="grow">
        <div>
          <strong>{l.label ?? l.serial}</strong>
          {#if l.multiplier && l.multiplier > 1}<span class="chip small">X{l.multiplier}</span>{/if}
        </div>
        <div class="small muted">{l.owner ?? 'ingen ägare'} · {l.serial}</div>
        <div class="dots" aria-label="Status per spel">
          {#each pages as p (p.game)}
            <span
              class="dot"
              class:won={p.bingoRows.length > 0}
              class:current={p.isCurrent}
              class:missing={!p.bricka}
              title={`${p.title}: ${p.status}`}>{p.game}</span
            >
          {/each}
        </div>
      </div>
      <span class="chevron" aria-hidden="true">›</span>
    </button>
  {:else}
    <p class="muted">Inga lotter än – lägg till dem nedan.</p>
  {/each}

  <PromptCopy />

  <section class="card">
    <h2>Lägg till lotter</h2>
    <p class="small muted">
      Klistra in JSON-svaret från fotoläsningen eller välj en fil. Lotter med samma serie-/lottnummer ersätts.
    </p>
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
{/if}

<style>
  .lott {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    text-align: left;
    min-height: 0;
  }
  .dots {
    display: flex;
    gap: 4px;
    margin-top: 6px;
  }
  .dot {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.7rem;
    font-weight: 700;
    background: var(--surface-2);
    color: var(--muted);
  }
  .dot.current {
    outline: 2px solid var(--accent);
    color: var(--accent);
  }
  .dot.won {
    background: var(--bingo);
    color: var(--bingo-text);
  }
  .dot.missing {
    background: transparent;
    border: 1px dashed var(--border);
  }
  .chevron {
    font-size: 1.8rem;
    color: var(--muted);
  }
  textarea {
    margin: 8px 0;
    font-family: ui-monospace, monospace;
    font-size: 0.85rem;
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
