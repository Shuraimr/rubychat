<!--
  "Invite people" for a room or a space: search, tick several, send. One sheet for every place that invites (room info, members, a new room,
  spaces); each of them had its own box where a full Matrix id had to be typed by heart. A failed invite stays ticked with its reason.
  Oda ya da alana "Kişi davet et": ara, birkaçını işaretle, gönder. Davet eden her yerin (oda bilgisi, üyeler, yeni oda, alanlar) tek sayfası;
  eskiden her birinin tam Matrix kimliğini ezbere yazdıran kendi kutusu vardı. Gitmeyen davet, nedeniyle birlikte işaretli kalır.
-->
<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { odaAyarlari, odaBaglantisi, uyeDavetEt } from "../api/komutlar";
  import type { BulunanKisi, Hata } from "../api/tipler";
  import { bildirim } from "../durum/bildirim.svelte";
  import { KisiArama, kimlikAdi, konustuklarim } from "../durum/kisiArama.svelte";
  import { odaAyarOnbellekOku, odaAyarOnbellekYaz } from "../durum/odaAyarOnbellek";
  import { uyeler } from "../durum/uyeler.svelte";
  import { t } from "../i18n";
  import { panoyaYaz } from "../pano";
  import AltSayfa from "./AltSayfa.svelte";
  import { hataCoz, zamanAsimli } from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";
  import KisiAra from "./KisiAra.svelte";

  let { odaId, onkapat }: { odaId: string; onkapat: () => void } = $props();

  const arama = new KisiArama();
  let secilenler = $state.raw<BulunanKisi[]>([]);
  let nedenler = $state<Record<string, string>>({});
  /** How many are done while sending · Gönderirken kaçı bitti */
  let giden = $state<number | null>(null);
  let toplam = $state(0);
  let ayar = $state.raw(untrack(() => odaAyarOnbellekOku(odaId)));
  let kapandi = false;
  onDestroy(() => {
    kapandi = true;
  });

  const uyelik = $derived(new Map(uyeler.al(odaId).liste.map((u) => [u.kullaniciId, u.uyelik])));
  const tanidik = $derived(konustuklarim().filter((k) => !["join", "invite", "ban"].includes(uyelik.get(k.kullaniciId) ?? "")).slice(0, 12));
  // With a closed room the link shows the room and nothing more, so it is not offered. · Kapalı odada bağlantı odayı gösterir ama içeri almaz; bu yüzden önerilmez.
  const baglantiIsler = $derived(!!ayar && ["acik", "istek", "alan"].includes(ayar.katilim));

  $effect(() => {
    const id = odaId;
    untrack(() => {
      void uyeler.yukle(id);
      odaAyarlari(id)
        .then((a) => {
          odaAyarOnbellekYaz(id, a);
          ayar = a;
        })
        .catch(() => {});
    });
  });

  function isaret(kimlik: string): { secili: boolean; neden?: string | null } {
    const u = uyelik.get(kimlik);
    const neden = u === "join" ? t("davet.uye") : u === "invite" ? t("davet.davetli") : u === "ban" ? t("davet.yasakli") : null;
    return { secili: secilenler.some((k) => k.kullaniciId === kimlik), neden };
  }
  function degistir(k: BulunanKisi) {
    delete nedenler[k.kullaniciId];
    const vardi = secilenler.some((s) => s.kullaniciId === k.kullaniciId);
    secilenler = vardi ? secilenler.filter((s) => s.kullaniciId !== k.kullaniciId) : [...secilenler, k];
    // The search served its purpose; the next name starts from an empty box. · Arama işini gördü; sıradaki ad boş kutudan başlar.
    if (!vardi) arama.sorgu = "";
  }

  async function gonder() {
    if (giden !== null || secilenler.length === 0) return;
    const sira = secilenler;
    toplam = sira.length;
    giden = 0;
    nedenler = {};
    const kalan: BulunanKisi[] = [];
    // One by one: servers limit how fast invites may follow each other. · Tek tek: sunucular davetlerin art arda hızını sınırlar.
    for (const k of sira) {
      try {
        await zamanAsimli(uyeDavetEt(odaId, k.kullaniciId), 30_000);
      } catch (e) {
        kalan.push(k);
        nedenler[k.kullaniciId] = (e as Partial<Hata>)?.tur === "yetki" ? t("davet.izinYok") : hataCoz(e).metin;
      }
      giden++;
    }
    giden = null;
    void uyeler.yukle(odaId);
    const olan = toplam - kalan.length;
    if (olan > 0) bildirim.goster(olan === 1 ? t("uyeler.davetGonderildi") : t("davet.gittiCok", { n: olan }));
    if (kapandi) return;
    secilenler = kalan;
    if (kalan.length === 0) onkapat();
  }

  async function baglantiKopyala() {
    try {
      await panoyaYaz(await zamanAsimli(odaBaglantisi(odaId), 10_000));
      bildirim.goster(t("alanYonet.baglantiKopyalandi"));
    } catch (e) {
      bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
    }
  }
</script>

{#snippet altlik()}
  <div class="form-eylem">
    {#if baglantiIsler}
      <button type="button" class="buton metin" onclick={() => void baglantiKopyala()}><Ikon ad="baglanti" boyut={18} />{t("alanYonet.baglantiyiKopyala")}</button>
    {/if}
    <button type="button" class="buton birincil" disabled={giden !== null || secilenler.length === 0} onclick={() => void gonder()}>
      {#if giden !== null}
        <span class="yuklenme"></span>{t("davet.gidiyor", { n: Math.min(giden + 1, toplam), toplam })}
      {:else}
        {secilenler.length > 1 ? t("davet.gonderCok", { n: secilenler.length }) : t("uyeler.davetGonder")}
      {/if}
    </button>
  </div>
{/snippet}

<AltSayfa baslik={t("uyeler.davetEt")} {onkapat} {altlik} minYukseklik="17rem">
  <div class="form">
    {#if secilenler.length}
      <ul class="secilenler" aria-label={t("davet.secilenler")}>
        {#each secilenler as k (k.kullaniciId)}
          <li>
            <button type="button" class="cipli" class:hatali={!!nedenler[k.kullaniciId]} disabled={giden !== null} aria-label={t("davet.cikar", { ad: k.ad ?? k.kullaniciId })} onclick={() => degistir(k)}>
              <span>{k.ad ?? kimlikAdi(k.kullaniciId)}</span><Ikon ad="kapat" boyut={14} />
            </button>
          </li>
        {/each}
      </ul>
      {#each secilenler.filter((k) => nedenler[k.kullaniciId]) as k (k.kullaniciId)}
        <p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{k.ad ?? kimlikAdi(k.kullaniciId)}: {nedenler[k.kullaniciId]}</span></p>
      {/each}
    {/if}

    <KisiAra {arama} sec={degistir} {isaret} kilitli={giden !== null} oneriler={tanidik} oneriBaslik={t("davet.tanidik")} />
    {#if tanidik.length === 0 && !arama.sorgu.trim()}<p class="not">{t("davet.bulunamazsa")}</p>{/if}
  </div>
</AltSayfa>

<style>
  .form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .secilenler { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  .secilenler li { max-width: 100%; }
  .cipli {
    max-width: 100%; min-height: 2.25rem; display: flex; align-items: center; gap: 6px; padding: 0 .625rem 0 .875rem; border-radius: var(--kose-2);
    background: var(--ton); color: var(--ton-ustu); font-size: .875rem; font-weight: 500;
  }
  .cipli > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cipli.hatali { background: color-mix(in srgb, var(--hata) 14%, var(--zemin)); color: var(--hata); }
  .not { font-size: .8125rem; line-height: 1.45; color: var(--yazi-2); }
</style>
