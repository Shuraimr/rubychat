<!--
  Settings card with one choice out of a few, each with its own explanation (who can join, who sees the history). Arrow keys move the choice.
  Birkaç seçenekten birinin seçildiği, her birinin açıklaması olan ayar kartı (kim katılabilir, geçmişi kim görür). Ok tuşları seçimi gezdirir.
-->
<script lang="ts" generics="T extends string">
  let {
    secenekler,
    deger,
    sec,
    etiketId,
    kilitli = false,
  }: {
    secenekler: { id: T; baslik: string; alt?: string }[];
    /** May be something that is not among the choices (a rule set by another app) · Seçenekler arasında olmayan bir şey olabilir (başka uygulamanın koyduğu kural) */
    deger: string;
    sec: (id: T) => void;
    /** Id of the heading that names the group · Grubun adını taşıyan başlığın kimliği */
    etiketId: string;
    kilitli?: boolean;
  } = $props();

  const secili = $derived(secenekler.findIndex((s) => s.id === deger));

  function klavye(e: KeyboardEvent, i: number) {
    const yon = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!yon || kilitli) return;
    e.preventDefault();
    const sonraki = (i + yon + secenekler.length) % secenekler.length;
    sec(secenekler[sonraki].id);
    (e.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[sonraki]?.focus();
  }
</script>

<div class="ay-kart" role="radiogroup" aria-labelledby={etiketId}>
  {#each secenekler as s, i (s.id)}
    <button
      type="button"
      class="ay-satir ay-radyo"
      class:secili={i === secili}
      role="radio"
      aria-checked={i === secili}
      tabindex={i === Math.max(0, secili) ? 0 : -1}
      disabled={kilitli}
      data-dalga
      onclick={() => sec(s.id)}
      onkeydown={(e) => klavye(e, i)}
    >
      <span class="ay-radyo-daire" aria-hidden="true"><span class="ay-radyo-nokta"></span></span>
      <span class="ay-metin">
        <strong>{s.baslik}</strong>
        {#if s.alt}<span>{s.alt}</span>{/if}
      </span>
    </button>
  {/each}
</div>
