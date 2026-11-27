<script lang="ts">
  import { COLUMNS, type Bricka, type Cell, type Column } from '@bingo/shared';

  let {
    bricka,
    called = new Set<number>(),
    bingoRows = [],
    closeRows = [],
    errorCells = new Set<string>(),
    editable = false,
    onCell,
  }: {
    bricka: Bricka;
    called?: ReadonlySet<number>;
    bingoRows?: readonly number[];
    /** Rows one number from bingo: the missing cell gets a ring. */
    closeRows?: readonly number[];
    /** Keys "row-col" of cells with errors. */
    errorCells?: ReadonlySet<string>;
    editable?: boolean;
    onCell?: (row: number, col: Column, value: Cell) => void;
  } = $props();

  const uncertain = $derived(new Set((bricka.uncertain ?? []).map((u) => `${u.row}-${u.col}`)));

  function edit(row: number, col: Column, e: Event) {
    const text = (e.currentTarget as HTMLInputElement).value.trim();
    const n = text === '' ? null : Number(text);
    onCell?.(row, col, n === null || Number.isInteger(n) ? n : null);
  }
</script>

<table class="bricka" class:editable>
  <thead>
    <tr>
      <th class="rownum"></th>
      {#each COLUMNS as col}<th>{col}</th>{/each}
    </tr>
  </thead>
  <tbody>
    {#each bricka.rows as cells, r}
      <tr class:bingo={bingoRows.includes(r)} class:close={closeRows.includes(r)} class:block-start={r > 0 && r % 5 === 0}>
        <td class="rownum">{r + 1}</td>
        {#each cells as n, c}
          {@const key = `${r}-${COLUMNS[c]}`}
          <td
            class:hit={n !== null && called.has(n)}
            class:err={errorCells.has(key)}
            class:unsure={uncertain.has(key)}
          >
            {#if editable}
              <input
                value={n ?? ''}
                inputmode="numeric"
                aria-label={`Rad ${r + 1} kolumn ${COLUMNS[c]}`}
                onchange={(e) => edit(r, COLUMNS[c]!, e)}
              />
            {:else}
              {n ?? '?'}
            {/if}
          </td>
        {/each}
      </tr>
    {/each}
  </tbody>
</table>

<style>
  .bricka {
    border-collapse: separate;
    border-spacing: 3px;
    margin: 0 auto;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  th {
    color: var(--accent);
    font-weight: 800;
    width: 2.6em;
  }
  td {
    background: var(--surface-2);
    border-radius: 6px;
    width: 2.6em;
    height: 2em;
    font-weight: 600;
  }
  .rownum {
    background: none;
    color: var(--muted);
    font-size: 0.7rem;
    font-weight: 400;
    width: 1.6em;
  }
  tr.block-start td {
    border-top: 6px solid transparent;
    background-clip: padding-box;
  }
  td.hit {
    background: var(--hit);
    color: var(--hit-text);
  }
  tr.bingo td:not(.rownum) {
    background: var(--bingo);
    color: var(--bingo-text);
  }
  tr.close td:not(.rownum):not(.hit) {
    box-shadow: inset 0 0 0 3px var(--hit);
    background: var(--surface);
  }
  tr.close .rownum {
    color: var(--text);
    font-weight: 800;
  }
  td.unsure {
    outline: 2px dashed var(--warn);
  }
  td.err {
    outline: 2px solid var(--error);
    background: var(--error-bg);
  }
  .editable input {
    width: 2.6em;
    padding: 2px;
    text-align: center;
    border: none;
    background: transparent;
    border-radius: 6px;
  }
</style>
