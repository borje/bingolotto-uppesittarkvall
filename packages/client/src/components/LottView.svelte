<script lang="ts">
  import type { GameState, Lott } from '@bingo/shared';
  import { buildLottPages } from '../lib/lottpages';
  import Carousel from './Carousel.svelte';
  import LottPage from './LottPage.svelte';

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

  <Carousel count={pages.length} start={game.currentGame - 1} prevLabel="Föregående spel" nextLabel="Nästa spel">
    {#snippet item(i: number)}
      <LottPage page={pages[i]!} serial={lott.serial} />
    {/snippet}
  </Carousel>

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

  .actions {
    margin-top: 4px;
  }
</style>
