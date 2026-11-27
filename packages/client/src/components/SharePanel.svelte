<script lang="ts">
  import QRCode from 'qrcode';

  let { code, onClose }: { code: string; onClose: () => void } = $props();

  const link = $derived(`${location.origin}/r/${code}`);
  let qr = $state('');
  let copied = $state(false);

  $effect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 240 }).then((url) => (qr = url));
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      copied = false;
    }
  }

  async function share() {
    try {
      await navigator.share({ title: 'Bingorättaren', text: `Gå med i rum ${code}`, url: link });
    } catch {
      /* cancelled or unsupported */
    }
  }
</script>

<section class="card share">
  <div class="row">
    <h2 class="grow">Bjud in</h2>
    <button class="link" onclick={onClose}>Stäng</button>
  </div>
  {#if qr}<img src={qr} alt={`QR-kod till rum ${code}`} width="240" height="240" />{/if}
  <p>Rumskod: <strong class="code">{code}</strong></p>
  <p class="small muted link-text">{link}</p>
  <div class="row">
    <button onclick={copy}>{copied ? 'Kopierad!' : 'Kopiera länk'}</button>
    {#if 'share' in navigator}<button onclick={share}>Dela…</button>{/if}
  </div>
</section>

<style>
  .share {
    text-align: center;
  }
  .share .row {
    justify-content: center;
  }
  img {
    border-radius: 8px;
    background: #fff;
  }
  .code {
    letter-spacing: 0.15em;
    font-size: 1.2rem;
  }
  .link-text {
    word-break: break-all;
  }
</style>
