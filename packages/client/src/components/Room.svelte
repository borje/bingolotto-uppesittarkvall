<script lang="ts">
  import { onDestroy } from 'svelte';
  import { RoomConnection, type ConnectionSnapshot } from '../lib/connection';
  import type { NewBingo } from '../lib/view';
  import GameTab from './GameTab.svelte';
  import LotterTab from './LotterTab.svelte';
  import SharePanel from './SharePanel.svelte';

  let { code, name, onLeave }: { code: string; name: string; onLeave: () => void } = $props();

  // svelte-ignore state_referenced_locally -- the room is re-created via {#key code}
  const conn = new RoomConnection(code);
  let snap = $state<ConnectionSnapshot>({ status: 'connecting' });
  let tab = $state<'game' | 'lotter'>('game');
  let showShare = $state(false);
  let alert = $state<NewBingo[]>([]);

  const unsubscribe = conn.subscribe((s) => (snap = s));
  const unBingo = conn.onBingo((bingos) => {
    alert = bingos;
    celebrate();
  });
  onDestroy(() => {
    unsubscribe();
    unBingo();
    conn.close();
  });

  function celebrate() {
    try {
      navigator.vibrate?.([200, 100, 200, 100, 400]);
    } catch {
      /* not supported */
    }
    try {
      const ctx = new AudioContext();
      [523, 659, 784, 1047].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.2, ctx.currentTime + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.12 + 0.3);
        osc.connect(gain).connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.12);
        osc.stop(ctx.currentTime + i * 0.12 + 0.3);
      });
    } catch {
      /* audio not available */
    }
  }

  const statusText: Record<ConnectionSnapshot['status'], string> = {
    connecting: 'Ansluter…',
    open: 'Ansluten',
    reconnecting: 'Återansluter…',
    'not-found': 'Rummet finns inte',
    closed: 'Frånkopplad',
  };
</script>

<header class="top">
  <button class="link" onclick={onLeave} aria-label="Lämna rummet">←</button>
  <div class="grow">
    <div class="room">Rum <strong>{code}</strong></div>
    <div class="small muted">
      <span class="dot {snap.status}"></span>{statusText[snap.status]} · {name}
    </div>
  </div>
  <button onclick={() => (showShare = !showShare)}>Dela</button>
</header>

{#if showShare}<SharePanel {code} onClose={() => (showShare = false)} />{/if}

{#if alert.length > 0}
  <div class="bingo-alert" role="alert">
    <strong>BINGO!</strong>
    {#each alert as b}
      <div>{b.name}{b.owner ? ` (${b.owner})` : ''} – rad {b.row + 1}</div>
    {/each}
    <button onclick={() => (alert = [])}>OK</button>
  </div>
{/if}

{#if snap.status === 'not-found'}
  <p class="error">{snap.error ?? 'Rummet finns inte'}</p>
  <button onclick={onLeave}>Tillbaka</button>
{:else if !snap.room}
  <p class="muted">Ansluter till rummet…</p>
{:else}
  <nav class="tabs">
    <button class:active={tab === 'game'} onclick={() => (tab = 'game')}>Spel</button>
    <button class:active={tab === 'lotter'} onclick={() => (tab = 'lotter')}>
      Lotter ({snap.room.lotter.length})
    </button>
  </nav>

  {#if snap.error}<p class="error" role="alert">{snap.error}</p>{/if}

  {#if tab === 'game'}
    <GameTab room={snap.room} me={name} send={(m) => conn.send(m)} />
  {:else}
    <LotterTab room={snap.room} me={name} send={(m) => conn.send(m)} />
  {/if}
{/if}

<style>
  .top {
    display: flex;
    gap: 8px;
    align-items: center;
    margin-bottom: 12px;
  }
  .top .link {
    font-size: 1.5rem;
  }
  .room {
    font-size: 1.1rem;
    letter-spacing: 0.05em;
  }
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-right: 6px;
    background: var(--warn);
  }
  .dot.open {
    background: var(--bingo);
  }
  .dot.not-found,
  .dot.closed {
    background: var(--error);
  }
  .tabs {
    display: flex;
    gap: 4px;
    margin-bottom: 12px;
  }
  .tabs button {
    flex: 1;
  }
  .tabs button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-text);
    font-weight: 600;
  }
  .bingo-alert {
    position: sticky;
    top: 8px;
    z-index: 10;
    background: var(--bingo);
    color: var(--bingo-text);
    border-radius: var(--radius);
    padding: 12px 16px;
    margin-bottom: 12px;
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.25);
    animation: pop 0.4s ease-out;
  }
  .bingo-alert strong {
    font-size: 1.6rem;
    display: block;
  }
  .bingo-alert button {
    margin-top: 8px;
  }
  @keyframes pop {
    from {
      transform: scale(0.8);
      opacity: 0;
    }
  }
</style>
