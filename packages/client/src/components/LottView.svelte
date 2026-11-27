<script lang="ts">
  import { untrack } from 'svelte';
  import type { GameState, Lott } from '@bingo/shared';
  import { buildLottPages } from '../lib/lottpages';
  import BrickaGrid from './BrickaGrid.svelte';

  let {
    lott,
    game,
    onClose,
    onRename,
    onEdit,
    onDelete,
  }: {
    lott: Lott;
    game: GameState;
    onClose: () => void;
    onRename: () => void;
    onEdit: () => void;
    onDelete: () => void;
  } = $props();

  const pages = $derived(buildLottPages(lott, game));
  let scroller: HTMLDivElement | undefined = $state();
  /** Index (0-based) of the page we are on or scrolling to. Updated immediately by the arrows. */
  let index = $state(0);
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  function scrollToIndex(i: number, smooth: boolean) {
    const page = scroller?.querySelectorAll<HTMLElement>('.page')[i];
    if (!scroller || !page) return;
    const left = page.offsetLeft - (scroller.clientWidth - page.offsetWidth) / 2;
    scroller.scrollTo({ left, behavior: smooth ? 'smooth' : 'instant' });
  }

  function go(i: number) {
    index = Math.max(0, Math.min(pages.length - 1, i));
    scrollToIndex(index, true);
  }

  /** The page whose centre is closest to the centre of the scroller. */
  function nearestIndex(): number {
    if (!scroller) return index;
    // At the ends the first/last page cannot be centred on a wide screen, so the edge decides.
    const maxLeft = scroller.scrollWidth - scroller.clientWidth;
    if (scroller.scrollLeft <= 1) return 0;
    if (scroller.scrollLeft >= maxLeft - 1) return pages.length - 1;
    const centre = scroller.scrollLeft + scroller.clientWidth / 2;
    let best = 0;
    let bestDistance = Infinity;
    scroller.querySelectorAll<HTMLElement>('.page').forEach((page, i) => {
      const distance = Math.abs(page.offsetLeft + page.offsetWidth / 2 - centre);
      if (distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    });
    return best;
  }

  // After the user swipes, read the page once the scrolling has settled.
  function onScroll() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => (index = nearestIndex()), 120);
  }

  // Open on the game being played – only once, not on every update from the server.
  $effect(() => {
    if (!scroller) return;
    const start = untrack(() => game.currentGame) - 1;
    index = start;
    scrollToIndex(start, false);
    return () => clearTimeout(settleTimer);
  });
</script>

<div class="view">
  <button class="link back" onclick={onClose}>← Alla lotter</button>

  <header class="head">
    <div class="grow">
      <h2>
        {lott.label ?? lott.serial}
        {#if lott.multiplier && lott.multiplier > 1}<span class="mult">X{lott.multiplier}</span>{/if}
      </h2>
      <div class="small muted">{lott.owner ?? 'ingen ägare'} · {lott.serial}</div>
    </div>
  </header>

  <div class="carousel">
    <button class="nav prev" onclick={() => go(index - 1)} disabled={index <= 0} aria-label="Föregående spel">‹</button>
    <button class="nav next" onclick={() => go(index + 1)} disabled={index >= pages.length - 1} aria-label="Nästa spel">›</button>
    <div class="pages" bind:this={scroller} onscroll={onScroll}>
    {#each pages as p (p.game)}
      <article class="page" class:current={p.isCurrent} class:won={p.bingoRows.length > 0} data-game={p.game}>
        <header class="page-top">
          <div class="title">{p.title}</div>
          <div class="meta">
            <span>{lott.serial}</span>
            {#if p.isCurrent}<span class="now">Spelas nu</span>{/if}
          </div>
        </header>
        {#if p.bricka}
          <div class="grid">
            <BrickaGrid bricka={p.bricka} called={p.called} bingoRows={p.bingoRows} />
          </div>
          <footer class="page-foot" class:bingo={p.bingoRows.length > 0}>
            {#if p.bingoRows.length > 0}
              {p.status} – rad {p.bingoRows.map((r) => r + 1).join(', ')}
            {:else}
              {p.called.size} ropade · {p.status}
            {/if}
          </footer>
        {:else}
          <div class="empty">
            <p><strong>Sidan saknas</strong></p>
            <p class="small">Den här sidan fanns inte med när lotten lästes in. Fotografera sidan och läs in lotten igen.</p>
          </div>
        {/if}
      </article>
    {/each}
  </div>
  </div>

  <div class="row actions">
    <button onclick={onRename}>Ändra namn</button>
    <button onclick={onEdit}>Rätta siffror</button>
    <button class="danger" onclick={onDelete}>Ta bort</button>
  </div>
</div>

<style>
  .back {
    margin-bottom: 4px;
  }
  .head {
    display: flex;
    align-items: center;
    margin-bottom: 10px;
  }
  .head h2 {
    font-size: 1.4rem;
    margin: 0;
  }
  .mult {
    display: inline-block;
    margin-left: 6px;
    padding: 1px 8px;
    border-radius: 999px;
    background: var(--hit);
    color: var(--hit-text);
    font-size: 0.85rem;
    vertical-align: middle;
  }

  .carousel {
    position: relative;
  }
  .nav {
    position: absolute;
    top: 50%;
    z-index: 2;
    transform: translateY(-50%);
    width: 44px;
    height: 44px;
    min-height: 0;
    padding: 0;
    border-radius: 50%;
    border: none;
    background: rgb(74 13 112 / 0.85);
    color: #fff;
    font-size: 2rem;
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding-bottom: 4px;
    box-shadow: 0 4px 12px rgb(0 0 0 / 0.25);
    transition: opacity 0.2s;
  }
  .nav.prev {
    left: -6px;
  }
  .nav.next {
    right: -6px;
  }
  .nav:disabled {
    opacity: 0;
    pointer-events: none;
  }
  .pages {
    position: relative; /* offsetParent for the pages, so offsetLeft is in scroll coordinates */
    display: flex;
    gap: 14px;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    padding: 6px 4px 14px;
    margin: 0 -16px;
    padding-inline: 16px;
    scrollbar-width: thin;
  }
  .page {
    flex: none;
    scroll-snap-align: center;
    width: min(320px, calc(100vw - 48px));
    background: var(--surface);
    border-radius: 16px;
    box-shadow:
      0 1px 2px rgb(0 0 0 / 0.06),
      0 8px 24px rgb(74 13 112 / 0.14);
    overflow: hidden;
    border: 2px solid transparent;
    display: flex;
    flex-direction: column;
  }
  .page.current {
    border-color: var(--accent);
  }
  .page.won {
    border-color: var(--bingo);
  }
  .page-top {
    background: linear-gradient(135deg, #4a0d70, #873b96);
    color: #fff;
    padding: 12px 14px 10px;
  }
  .title {
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: 0.01em;
    color: #f5d410;
  }
  .meta {
    display: flex;
    justify-content: space-between;
    font-size: 0.78rem;
    opacity: 0.9;
    font-variant-numeric: tabular-nums;
  }
  .now {
    background: #f5d410;
    color: #1f0a33;
    border-radius: 999px;
    padding: 0 8px;
    font-weight: 700;
  }
  .grid {
    padding: 10px 6px 4px;
    display: flex;
    justify-content: center;
  }
  .page-foot {
    margin-top: auto;
    padding: 8px 14px 12px;
    font-size: 0.85rem;
    color: var(--muted);
    text-align: center;
  }
  .page-foot.bingo {
    color: var(--bingo-text);
    background: var(--bingo);
    font-weight: 800;
    padding-top: 10px;
  }
  .empty {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
    padding: 40px 20px;
    color: var(--muted);
    background: repeating-linear-gradient(-45deg, transparent 0 12px, var(--surface-2) 12px 24px);
    min-height: 420px;
  }
  .empty p {
    margin: 4px 0;
  }
  .actions {
    margin-top: 4px;
  }
</style>
