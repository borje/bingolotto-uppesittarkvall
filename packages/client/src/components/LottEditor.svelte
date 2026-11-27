<script lang="ts">
  import {
    GAMES,
    reviewBricka,
    validateLott,
    type Bricka,
    type Cell,
    type CellProblem,
    type Column,
    type GameNumber,
    type Lott,
  } from '@bingo/shared';
  import { setCell } from '../lib/importing';
  import BrickaGrid from './BrickaGrid.svelte';

  let {
    lotter: initial,
    title,
    existing,
    onSave,
    onCancel,
  }: { lotter: Lott[]; title?: string; existing: string[]; onSave: (l: Lott[]) => void; onCancel: () => void } = $props();

  // svelte-ignore state_referenced_locally -- editing a copy of the initial lotter
  let lotter = $state<Lott[]>(structuredClone($state.snapshot(initial)));
  let showAll = $state(new Set<number>());

  interface LottReview {
    /** Problems that are not about a single cell (serial, owner, duplicated game pages). */
    general: string[];
    brickor: { bricka: Bricka; problems: CellProblem[] }[];
    missingGames: GameNumber[];
    errors: number;
    warnings: number;
  }

  function reviewLott(lott: Lott): LottReview {
    const general: string[] = [];
    if (!lott.serial.trim()) general.push('Serie-/lottnummer saknas – skriv av det från lotten.');
    if (!lott.owner?.trim()) general.push('Ägare saknas – skriv in vems lotten är.');
    for (const issue of validateLott(lott))
      if (issue.code === 'duplicate-game') general.push(`Sidan för spel ${issue.game} finns två gånger – ta bort den ena i JSON:en.`);
    const brickor = lott.brickor.map((bricka) => ({ bricka, problems: reviewBricka(bricka).problems }));
    const all = brickor.flatMap((b) => b.problems);
    return {
      general,
      brickor,
      missingGames: GAMES.filter((g) => !lott.brickor.some((b) => b.game === g)),
      errors: general.length + all.filter((p) => p.severity === 'error').length,
      warnings: all.filter((p) => p.severity === 'warning').length,
    };
  }

  const reviews = $derived(lotter.map(reviewLott));
  const serialClash = $derived(new Set(lotter.map((l) => l.serial).filter((s, i, all) => all.indexOf(s) !== i)));
  const totalErrors = $derived(reviews.reduce((n, r) => n + r.errors, 0) + serialClash.size);
  const totalWarnings = $derived(reviews.reduce((n, r) => n + r.warnings, 0));
  const canSave = $derived(totalErrors === 0);

  const errorCells = (problems: CellProblem[]) =>
    new Set(problems.filter((p) => p.severity === 'error').map((p) => `${p.row}-${p.col}`));

  const suggestionsOf = (r: LottReview) =>
    r.brickor.flatMap(({ bricka, problems }) =>
      problems.filter((p) => p.suggestion !== undefined).map((p) => ({ game: bricka.game, p })),
    );

  function edit(i: number, game: GameNumber, row: number, col: Column, value: Cell) {
    lotter[i] = setCell(lotter[i]!, game, row, col, value);
  }

  function applyAll(i: number) {
    for (const { game, p } of suggestionsOf(reviews[i]!)) edit(i, game, p.row, p.col, p.suggestion!);
  }

  function summary(problems: CellProblem[]): string {
    const errors = problems.filter((p) => p.severity === 'error').length;
    const warnings = problems.length - errors;
    return [errors && `${errors} att rätta`, warnings && `${warnings} ${warnings === 1 ? 'osäker' : 'osäkra'}`]
      .filter(Boolean)
      .join(', ');
  }
</script>

<section class="card">
  <div class="row">
    <h2 class="grow">{title ?? `Granska ${lotter.length} ${lotter.length === 1 ? 'lott' : 'lotter'}`}</h2>
    <button class="link" onclick={onCancel}>Avbryt</button>
  </div>
  {#if totalErrors === 0 && totalWarnings === 0}
    <p class="ok">Allt ser rätt ut – varje bricka har 1–75 precis en gång. Spara när du vill.</p>
  {:else}
    <p class="small">
      {#if totalErrors > 0}<strong>{totalErrors} {totalErrors === 1 ? 'ruta' : 'rutor'} att rätta</strong> innan du kan spara.{/if}
      {#if totalWarnings > 0}{totalWarnings} {totalWarnings === 1 ? 'osäker avläsning' : 'osäkra avläsningar'} bör jämföras med lotten.{/if}
    </p>
    <ul class="legend small">
      <li><span class="swatch err"></span>Fel: tryck på rutan och skriv rätt nummer, eller använd förslaget.</li>
      <li><span class="swatch unsure"></span>Osäker: stämmer numret med lotten behöver du inte göra något.</li>
    </ul>
  {/if}
</section>

{#each lotter as lott, i}
  {@const review = reviews[i]!}
  {@const suggestions = suggestionsOf(review)}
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
    {#each review.general as message}<p class="error">{message}</p>{/each}
    {#if review.missingGames.length > 0}
      <p class="small muted">
        Ingen sida för spel {review.missingGames.join(', ')} – lotten visas som "saknas" i de spelen. Det går bra att
        spara ändå.
      </p>
    {/if}

    {#if suggestions.length > 1}
      <button class="suggest-all" onclick={() => applyAll(i)}>Använd alla {suggestions.length} förslag</button>
    {/if}

    {#each review.brickor as { bricka, problems } (bricka.game)}
      {#if problems.length > 0 || showAll.has(i)}
        <h3>Spel {bricka.game}{problems.length > 0 ? ` – ${summary(problems)}` : ' – ser rätt ut'}</h3>
        {#if problems.length > 0}
          <ul class="problems small">
            {#each problems as p (`${p.row}-${p.col}`)}
              <li class:warn={p.severity === 'warning'}>
                <span class="grow">{p.message}</span>
                {#if p.suggestion !== undefined}
                  <button class="use" onclick={() => edit(i, bricka.game, p.row, p.col, p.suggestion!)}>
                    Använd {p.suggestion}
                  </button>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
        <div class="grid-wrap">
          <BrickaGrid
            {bricka}
            editable
            errorCells={errorCells(problems)}
            onCell={(row, col, value) => edit(i, bricka.game, row, col, value)}
          />
        </div>
      {/if}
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
  {#if !canSave}<span class="small muted">Rätta de röda rutorna först</span>{/if}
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
  .ok {
    color: var(--bingo);
    font-weight: 600;
    margin: 0;
  }
  .legend {
    list-style: none;
    padding: 0;
    margin: 6px 0 0;
  }
  .legend li {
    display: flex;
    gap: 8px;
    align-items: center;
    margin: 4px 0;
  }
  .swatch {
    flex: none;
    width: 18px;
    height: 14px;
    border-radius: 4px;
    background: var(--surface-2);
  }
  .swatch.err {
    outline: 2px solid var(--error);
    background: var(--error-bg);
  }
  .swatch.unsure {
    outline: 2px dashed var(--warn);
  }
  h3 {
    margin-top: 12px;
  }
  .problems {
    list-style: none;
    padding: 0;
    margin: 0 0 8px;
  }
  .problems li {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 4px 0;
    color: var(--error);
    border-bottom: 1px solid var(--border);
  }
  .problems li.warn {
    color: var(--warn);
  }
  .problems .use {
    min-height: 32px;
    padding: 2px 10px;
    white-space: nowrap;
  }
  .suggest-all {
    margin-bottom: 4px;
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
