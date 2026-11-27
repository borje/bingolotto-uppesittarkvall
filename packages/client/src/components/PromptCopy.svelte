<script lang="ts">
  import promptFile from '../../../../extraction/PROMPT.md?raw';
  import schemaText from '../../../../extraction/lotter.schema.json?raw';
  import { copyText } from '../lib/clipboard';
  import { buildExtractionPrompt } from '../lib/prompt';

  let { owner }: { owner: string } = $props();

  const text = $derived(buildExtractionPrompt(promptFile, JSON.parse(schemaText), owner));
  let status = $state<'idle' | 'copied' | 'failed'>('idle');
  let showText = $state(false);

  async function copy() {
    status = (await copyText(text)) ? 'copied' : 'failed';
    if (status === 'failed') showText = true;
  }

  async function share() {
    try {
      await navigator.share({ title: 'Fotoläsning av lotter', text });
    } catch {
      /* cancelled */
    }
  }
</script>

<section class="card">
  <h2>Läs lotter från foto</h2>
  <ol class="small steps">
    <li>Kopiera prompten{owner.trim() ? ` (ägare: ${owner.trim()})` : ''}.</li>
    <li>Öppna Claude-appen, klistra in prompten och bifoga foton av lottsidorna.</li>
    <li>Kopiera JSON-svaret och klistra in det i rutan nedan.</li>
  </ol>
  <div class="row">
    <button class="primary" onclick={copy}>
      {status === 'copied' ? 'Kopierad!' : 'Kopiera prompt'}
    </button>
    {#if 'share' in navigator}<button onclick={share}>Dela prompt…</button>{/if}
    <button class="link" onclick={() => (showText = !showText)}>{showText ? 'Dölj' : 'Visa'} text</button>
  </div>
  {#if status === 'failed'}
    <p class="error">Kunde inte kopiera automatiskt – markera texten nedan och kopiera den.</p>
  {/if}
  {#if showText}
    <textarea readonly rows="8" value={text} onfocus={(e) => e.currentTarget.select()} aria-label="Prompt"></textarea>
  {/if}
</section>

<style>
  .steps {
    margin: 0 0 10px;
    padding-left: 20px;
  }
  textarea {
    margin-top: 8px;
    font-family: ui-monospace, monospace;
    font-size: 0.75rem;
  }
</style>
