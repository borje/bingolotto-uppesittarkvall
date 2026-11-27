<script lang="ts">
  import { hasErrors, validateLott, type Cell, type Column, type GameNumber, type Issue, type Lott } from '@bingo/shared';
  import { setCell } from '../lib/importing';
  import BrickaGrid from './BrickaGrid.svelte';

  let {
    lotter: initial,
    existing,
    onSave,
    onCancel,
  }: { lotter: Lott[]; existing: string[]; onSave: (l: Lott[]) => void; onCancel: () => void } = $props();

  // svelte-ignore state_referenced_locally -- editing a copy of the initial lotter
  let lotter = $state<Lott[]>(structuredClone($state.snapshot(initial)));

  function issuesOf(lott: Lott): Issue[] {
    const issues = validateLott(lott);
    if (!lott.serial.trim())
      issues.unshift({ severity: 'error', code: 'invalid-structure', message: 'Serie-/lottnummer saknas' });
    return issues;
  }

  const issues = $derived(lotter.map(issuesOf));
  const serialClash = $derived(new Set(lotter.map((l) => l.serial).filter((s, i, all) => all.indexOf(s) !== i)));
  const canSave = $derived(issues.every((i) => !hasErrors(i)) && serialClash.size === 0);
  const errorCount = $derived(issues.flat().filter((i) => i.severity === 'error').length);

  function errorCells(i: number, game: GameNumber): Set<string> {
    return new Set(
      issues[i]!.filter((x) => x.severity === 'error' && x.game === game && x.row !== undefined).map((x) => `${x.row}-${x.col}`),
    );
  }

  function edit(i: number, game: GameNumber, row: number, col: Column, value: Cell) {
    lotter[i] = setCell(lotter[i]!, game, row, col, value);
  }

  /** Show brickor that need attention; all of them for a lott typed by hand. */
  function brickorToShow(i: number) {
    const lott = lotter[i]!;
    const flagged = new Set(issues[i]!.map((x) => x.game));
    return lott.brickor.filter((b) => flagged.has(b.game) || showAll.has(i));
  }

  let showAll = $state(new Set<number>());
</script>

<section class="card">
  <div class="row">
    <h2 class="grow">Granska {lotter.length} {lotter.length === 1 ? 'lott' : 'lotter'}</h2>
    <button class="link" onclick={onCancel}>Avbryt</button>
  </div>
  <p class="small muted">
    {#if errorCount === 0}
      Alla brickor ser rätt ut. Varje bricka innehåller 1–75 precis en gång.
    {:else}
      {errorCount} fel att rätta. Röda rutor är fel, streckade är osäkra avläsningar. Jämför med papperslotten.
    {/if}
  </p>
</section>

{#each lotter as lott, i}
  <article class="card">
    <div class="fields">
      <label>
        <span class="small">Serie-/lottnummer</span>
        <input bind:value={lott.serial} />
      </label>
      <label>
        <span class="small">Namn</span>
        <input value={lott.label ?? ''} oninput={(e) => (lott.label = e.currentTarget.value || undefined)} />
      </label>
      <label>
        <span class="small">Ägare</span>
        <input value={lott.owner ?? ''} oninput={(e) => (lott.owner = e.currentTarget.value || undefined)} />
      </label>
    </div>
    {#if existing.includes(lott.serial)}<p class="small muted">Ersätter lotten som redan finns i rummet.</p>{/if}
    {#if serialClash.has(lott.serial)}<p class="error">Samma serie-/lottnummer finns flera gånger.</p>{/if}

    {#if issues[i]!.length > 0}
      <ul class="issues small">
        {#each issues[i]!.slice(0, 8) as issue}
          <li class:warn={issue.severity === 'warning'}>{issue.message}</li>
        {/each}
        {#if issues[i]!.length > 8}<li>…och {issues[i]!.length - 8} till</li>{/if}
      </ul>
    {/if}

    {#each brickorToShow(i) as b (b.game)}
      <h3>Spel {b.game}</h3>
      <div class="grid-wrap">
        <BrickaGrid
          bricka={b}
          editable
          errorCells={errorCells(i, b.game)}
          onCell={(row, col, value) => edit(i, b.game, row, col, value)}
        />
      </div>
    {/each}
    {#if !showAll.has(i)}
      <button class="link" onclick={() => (showAll = new Set([...showAll, i]))}>Visa alla brickor</button>
    {/if}
  </article>
{/each}

<div class="row actions">
  <button class="primary" disabled={!canSave} onclick={() => onSave($state.snapshot(lotter) as Lott[])}>
    Spara till rummet
  </button>
  <button onclick={onCancel}>Avbryt</button>
</div>

<style>
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 8px;
    margin-bottom: 8px;
  }
  .fields label {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .issues {
    color: var(--error);
    padding-left: 20px;
  }
  .issues .warn {
    color: var(--warn);
  }
  .grid-wrap {
    overflow-x: auto;
    margin-bottom: 12px;
  }
  .actions {
    position: sticky;
    bottom: 8px;
    background: var(--bg);
    padding: 8px 0;
  }
</style>
