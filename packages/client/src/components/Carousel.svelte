<script lang="ts">
  import { untrack, type Snippet } from 'svelte';

  /** Horizontally swipeable pages with left/right arrows, one page centred at a time. */
  let {
    count,
    start = 0,
    item,
    prevLabel = 'Föregående',
    nextLabel = 'Nästa',
  }: {
    count: number;
    /** Page to open on (0-based). Only read when the carousel is created. */
    start?: number;
    item: Snippet<[number]>;
    prevLabel?: string;
    nextLabel?: string;
  } = $props();

  let scroller: HTMLDivElement | undefined = $state();
  /** Index of the page we are on or scrolling to. Updated immediately by the arrows. */
  let index = $state(0);
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  const slots = () => scroller?.querySelectorAll<HTMLElement>(':scope > .slot') ?? [];

  function scrollToIndex(i: number, smooth: boolean) {
    const slot = slots()[i];
    if (!scroller || !slot) return;
    const left = slot.offsetLeft - (scroller.clientWidth - slot.offsetWidth) / 2;
    scroller.scrollTo({ left, behavior: smooth ? 'smooth' : 'instant' });
  }

  function go(i: number) {
    index = Math.max(0, Math.min(count - 1, i));
    scrollToIndex(index, true);
  }

  /** The page whose centre is closest to the centre of the scroller. */
  function nearestIndex(): number {
    if (!scroller) return index;
    // At the ends the first/last page cannot be centred on a wide screen, so the edge decides.
    const maxLeft = scroller.scrollWidth - scroller.clientWidth;
    if (scroller.scrollLeft <= 1) return 0;
    if (scroller.scrollLeft >= maxLeft - 1) return count - 1;
    const centre = scroller.scrollLeft + scroller.clientWidth / 2;
    let best = 0;
    let bestDistance = Infinity;
    slots().forEach((slot, i) => {
      const distance = Math.abs(slot.offsetLeft + slot.offsetWidth / 2 - centre);
      if (distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    });
    return best;
  }

  // After a swipe, read the page once the scrolling has settled.
  function onScroll() {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => (index = nearestIndex()), 120);
  }

  // Open on the start page – once, not on every update.
  $effect(() => {
    if (!scroller) return;
    const first = untrack(() => Math.max(0, Math.min(count - 1, start)));
    index = first;
    scrollToIndex(first, false);
    return () => clearTimeout(settleTimer);
  });

  // If pages disappear (e.g. a filter), stay inside the range.
  $effect(() => {
    if (count > 0 && untrack(() => index) > count - 1) go(count - 1);
  });
</script>

<div class="carousel">
  <button class="nav prev" onclick={() => go(index - 1)} disabled={index <= 0} aria-label={prevLabel}>‹</button>
  <button class="nav next" onclick={() => go(index + 1)} disabled={index >= count - 1} aria-label={nextLabel}>›</button>
  <div class="pages" bind:this={scroller} onscroll={onScroll}>
    {#each { length: count } as _, i}
      <div class="slot">{@render item(i)}</div>
    {/each}
  </div>
</div>

<style>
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
    padding: 0 0 4px;
    border-radius: 50%;
    border: none;
    background: rgb(74 13 112 / 0.85);
    color: #fff;
    font-size: 2rem;
    line-height: 1;
    display: flex;
    align-items: center;
    justify-content: center;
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
    --slot: min(320px, calc(100vw - 48px));
    --gap: 14px;
    position: relative; /* offsetParent for the slots, so offsetLeft is in scroll coordinates */
    display: flex;
    gap: var(--gap);
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    padding: 6px 0 14px;
    margin: 0 -16px;
    scrollbar-width: thin;
  }
  /* Spacers so the first and last page can also scroll to the centre. */
  .pages::before,
  .pages::after {
    content: '';
    flex: none;
    width: max(2px, calc(50% - var(--slot) / 2 - var(--gap)));
  }
  .slot {
    flex: none;
    scroll-snap-align: center;
    width: var(--slot);
  }
</style>
