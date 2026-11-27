<script lang="ts">
  import { GAMES, columnOf, type ClientMessage, type GameNumber, type LottStanding, type RoomState } from '@bingo/shared';
  import { parseNumberInput } from '../lib/input';
  import { buildBrickorView, buildGameView } from '../lib/view';
  import Carousel from './Carousel.svelte';
  import LottPage from './LottPage.svelte';
  import { buildLottPages } from '../lib/lottpages';

  let { room, me, send }: { room: RoomState; me: string; send: (m: ClientMessage) => void } = $props();

  let mineOnly = $state(false);
  let input = $state('');
  let inputError = $state('');
  let open = $state<string | null>(null);
  let numberField: HTMLInputElement | undefined = $state();

  const view = $derived(buildGameView(room, { me, mineOnly }));

  /** "brickor" (default) = every lott's page for the current game, sorted by name; "lista" = sorted by closest to bingo. */
  let mode = $state<'lista' | 'brickor'>('brickor');
  const brickor = $derived(mode === 'brickor' ? buildBrickorView(room, { me, mineOnly }) : []);
  function setMode(m: 'lista' | 'brickor') {
    mode = m;
  }


  function submit(e: SubmitEvent) {
    e.preventDefault();
    const parsed = parseNumberInput(input, room.game.called[view.game]);
    if (!parsed.ok) {
      inputError = parsed.message;
      return;
    }
    send({ type: 'call', game: view.game, number: parsed.number });
    input = '';
    inputError = '';
    numberField?.focus();
  }

  function uncall(n: number) {
    if (confirm(`Ta bort ${columnOf(n)} ${n} från spel ${view.game}?`)) send({ type: 'uncall', game: view.game, number: n });
  }

  let confirmReset = $state(false);
  const calledInGame = $derived(room.game.called[view.game].length);
  const calledInAll = $derived(GAMES.reduce((n, g) => n + room.game.called[g].length, 0));

  function reset(game?: GameNumber) {
    send(game === undefined ? { type: 'resetCalled' } : { type: 'resetCalled', game });
    confirmReset = false;
  }

  function setGame(g: GameNumber) {
    if (g !== view.game) send({ type: 'setGame', game: g });
  }

  function statusText(s: LottStanding): string {
    if (!s.hasBricka) return `Bricka för spel ${view.game} saknas`;
    if (s.nextMissing === null) return 'Alla rader klara';
    const rows = s.rowsAtNextMissing > 1 ? ` (${s.rowsAtNextMissing} rader)` : '';
    return `${s.nextMissing} kvar${rows}`;
  }

  function closestMissing(s: LottStanding): string[] {
    if (s.nextMissing === null || s.nextMissing > 2) return [];
    return s.rowMissing
      .filter((m) => m.length === s.nextMissing)
      .slice(0, 3)
      .map((m) => m.map((n) => `${columnOf(n)} ${n}`).join(' + '));
  }
</script>

<section class="card">
  <div class="games" role="group" aria-label="Spel">
    {#each GAMES as g}
      <button class:active={g === view.game} onclick={() => setGame(g)}>
        Spel {g}
      </button>
    {/each}
  </div>

  <form class="entry" onsubmit={submit}>
    <input
      bind:this={numberField}
      bind:value={input}
      inputmode="numeric"
      enterkeyhint="send"
      autocomplete="off"
      placeholder="Nummer"
      aria-label="Ropat nummer"
    />
    <button class="primary">Lägg till</button>
  </form>
  {#if inputError}<p class="error" role="alert">{inputError}</p>{/if}

  <div class="called-head">
    <span class="small muted grow">Ropade ({view.called.length})</span>
    {#if calledInAll > 0}
      <button class="reset" onclick={() => (confirmReset = !confirmReset)} aria-expanded={confirmReset}>
        Nollställ nummer
      </button>
    {/if}
  </div>
  {#if confirmReset}
    <div class="confirm" role="alertdialog" aria-labelledby="reset-title">
      <strong id="reset-title">Är du säker?</strong>
      <p class="small">De ropade numren tas bort för alla i rummet. Det går inte att ångra.</p>
      <div class="row">
        <button class="danger-solid" disabled={calledInGame === 0} onclick={() => reset(view.game)}>
          Nollställ spel {view.game}
        </button>
        <button class="danger-solid" onclick={() => reset()}>Nollställ alla spel</button>
        <button onclick={() => (confirmReset = false)}>Avbryt</button>
      </div>
    </div>
  {/if}
  <div class="called">
    {#each view.called as c, i}
      <button class="chip" class:latest={i === 0} onclick={() => uncall(c.number)} title="Ta bort">
        {c.letter} {c.number}
      </button>
    {:else}
      <span class="small muted">inga än</span>
    {/each}
  </div>
</section>

{#if view.watch.length > 0}
  <section class="card watch">
    <h2>Ger bingo nu</h2>
    <div class="row">
      {#each view.watch as w}
        <span class="chip hit" title={w.serials.join(', ')}>
          <strong>{w.letter} {w.number}</strong>
          <span class="small">· {w.serials.length} {w.serials.length === 1 ? 'lott' : 'lotter'}</span>
        </span>
      {/each}
    </div>
  </section>
{/if}

<h2 class="lotter-title">Lotter {view.bingoCount > 0 ? `· ${view.bingoCount} med bingo` : ''}</h2>
<div class="toggles">
  <div class="toggle" role="group" aria-label="Visning">
    <button class:active={mode === 'brickor'} onclick={() => setMode('brickor')}>Brickor</button>
    <button class:active={mode === 'lista'} onclick={() => setMode('lista')}>Lista</button>
  </div>
  <div class="toggle" role="group" aria-label="Filter">
    <button class:active={!mineOnly} onclick={() => (mineOnly = false)}>Alla</button>
    <button class:active={mineOnly} onclick={() => (mineOnly = true)}>Mina</button>
  </div>
</div>

{#snippet brickaItem(item: (typeof brickor)[number])}
  <div class="who">
    <strong>{item.lott.label ?? item.lott.serial}</strong>
    {#if item.lott.multiplier && item.lott.multiplier > 1}<span class="chip small">X{item.lott.multiplier}</span>{/if}
    <span class="small muted">{item.lott.owner ?? ''}</span>
  </div>
  <LottPage page={item.page} serial={item.lott.serial} />
{/snippet}

{#if mode === 'brickor'}
  {#if brickor.length === 0}
    <p class="muted">
      {mineOnly ? `Inga lotter med ägare "${me}".` : 'Inga lotter i rummet än – lägg till under fliken Lotter.'}
    </p>
  {:else}
    {#key mineOnly}
      <Carousel count={brickor.length} prevLabel="Föregående lott" nextLabel="Nästa lott">
        {#snippet item(i: number)}
          {@render brickaItem(brickor[i]!)}
        {/snippet}
      </Carousel>
    {/key}
  {/if}
{:else}

{#each view.standings as s (s.serial)}
  {@const lott = room.lotter.find((l) => l.serial === s.serial)}
  <article class="card lott" class:has-bingo={s.bingoRows.length > 0} class:close={s.nextMissing === 1}>
    <button class="lott-head" onclick={() => (open = open === s.serial ? null : s.serial)} aria-expanded={open === s.serial}>
      <div class="grow">
        <div>
          <strong>{s.name}</strong>
          {#if s.multiplier && s.multiplier > 1}<span class="chip small">X{s.multiplier}</span>{/if}
        </div>
        <div class="small muted">{s.owner ?? 'ingen ägare'} · {s.serial}</div>
      </div>
      <div class="status">
        {#if s.bingoRows.length > 0}
          <span class="chip bingo">BINGO{s.bingoRows.length > 1 ? ` ×${s.bingoRows.length}` : ''}</span>
        {/if}
        <span class="small">{statusText(s)}</span>
      </div>
    </button>
    {#if closestMissing(s).length > 0}
      <div class="small missing">Saknar: {closestMissing(s).join(' eller ')}</div>
    {/if}
    {#if s.bingoRows.length > 0}
      <div class="small">Bingo på rad {s.bingoRows.map((r) => r + 1).join(', ')}</div>
    {/if}
    {#if open === s.serial && lott}
      <div class="page-wrap">
        <LottPage page={buildLottPages(lott, room.game)[view.game - 1]!} serial={lott.serial} />
      </div>
    {/if}
  </article>
{:else}
  <p class="muted">
    {mineOnly ? `Inga lotter med ägare "${me}".` : 'Inga lotter i rummet än – lägg till under fliken Lotter.'}
  </p>
{/each}
{/if}

<style>
  .games {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 4px;
    margin-bottom: 10px;
  }
  .games button {
    padding: 6px 2px;
    font-size: 0.9rem;
  }
  .games button.active,
  .toggle button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-text);
    font-weight: 600;
  }
  .entry {
    display: flex;
    gap: 8px;
  }
  .entry input {
    font-size: 1.8rem;
    font-weight: 700;
    text-align: center;
    padding: 6px;
  }
  .entry button {
    font-size: 1.1rem;
  }
  .called {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin-top: 6px;
  }
  .called .chip {
    border: none;
    min-height: 0;
  }
  .called .chip.latest {
    background: var(--accent);
    color: var(--accent-text);
    font-weight: 700;
    font-size: 1.1rem;
  }
  .lotter-title {
    margin: 16px 0 6px;
  }
  .toggles {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .who {
    display: flex;
    gap: 6px;
    align-items: baseline;
    margin: 0 4px 6px;
  }
  .called-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
  }
  .reset {
    min-height: 32px;
    padding: 2px 12px;
    font-size: 0.85rem;
    color: var(--error);
    border-color: var(--error);
  }
  .confirm {
    margin-top: 6px;
    padding: 10px 12px;
    border: 2px solid var(--error);
    border-radius: 10px;
    background: var(--error-bg);
  }
  .confirm p {
    margin: 4px 0 8px;
  }
  .danger-solid {
    background: var(--error);
    border-color: var(--error);
    color: #fff;
    font-weight: 600;
  }
  .toggle {
    display: flex;
    gap: 2px;
  }
  .toggle button {
    min-height: 34px;
    padding: 4px 12px;
  }
  .lott {
    padding: 0;
  }
  .lott-head {
    display: flex;
    gap: 8px;
    align-items: center;
    width: 100%;
    text-align: left;
    border: none;
    background: none;
    padding: 12px;
  }
  .lott.close {
    border-color: var(--hit);
    border-width: 2px;
  }
  .lott.has-bingo {
    border-color: var(--bingo);
    border-width: 2px;
  }
  .status {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    text-align: right;
  }
  .lott > .small {
    padding: 0 12px 8px;
  }
  .missing {
    font-weight: 600;
  }
  .page-wrap {
    width: min(320px, 100%);
    margin: 0 auto 14px;
  }
</style>
