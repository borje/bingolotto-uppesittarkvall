<script lang="ts">
  import { normalizeRoomCode } from '@bingo/shared';
  import Start from './components/Start.svelte';
  import Room from './components/Room.svelte';
  import { savedName } from './lib/storage';

  function codeFromPath(): string | null {
    const m = /^\/r\/([^/]+)/.exec(location.pathname);
    return m ? normalizeRoomCode(decodeURIComponent(m[1]!)) : null;
  }

  let code = $state(codeFromPath());
  let name = $state(savedName());

  function enter(roomCode: string, displayName: string) {
    name = displayName;
    code = roomCode;
    history.pushState(null, '', `/r/${roomCode}`);
  }

  function leave() {
    code = null;
    history.pushState(null, '', '/');
  }

  $effect(() => {
    const onPop = () => (code = codeFromPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  });
</script>

{#if code && name}
  {#key code}
    <Room {code} {name} onLeave={leave} />
  {/key}
{:else}
  <Start initialCode={code ?? ''} onEnter={enter} />
{/if}
