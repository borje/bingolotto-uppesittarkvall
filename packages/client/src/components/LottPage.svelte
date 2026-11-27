<script lang="ts">
  import type { LottPage } from '../lib/lottpages';
  import BrickaGrid from './BrickaGrid.svelte';

  /** One paper-like page of a lott: game title, serial, bricka and status. */
  let { page, serial }: { page: LottPage; serial: string } = $props();
</script>

<article class="page" class:current={page.isCurrent} class:won={page.bingoRows.length > 0}>
  <header class="page-top">
    <div class="title">{page.title}</div>
    <div class="meta">
      <span>{serial}</span>
      {#if page.isCurrent}<span class="now">Spelas nu</span>{/if}
    </div>
  </header>
  {#if page.bricka}
    <div class="grid">
      <BrickaGrid bricka={page.bricka} called={page.called} bingoRows={page.bingoRows} closeRows={page.closeRows} />
    </div>
    <footer class="page-foot" class:bingo={page.bingoRows.length > 0}>
      {#if page.bingoRows.length > 0}
        {page.status} – rad {page.bingoRows.map((r) => r + 1).join(', ')}
      {:else}
        {page.called.size} ropade · {page.status}
      {/if}
    </footer>
  {:else}
    <div class="empty">
      <p><strong>Sidan saknas</strong></p>
      <p class="small">Den här sidan fanns inte med när lotten lästes in. Fotografera sidan och läs in lotten igen.</p>
    </div>
  {/if}
</article>

<style>
  .page {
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
</style>
