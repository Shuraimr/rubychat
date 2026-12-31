<!--
  Side rail of the wide layout: desktop and tablet (Figma 18:555). Phones have the dock (AltDock).
   - Top: Chats (unread badge), Spaces, Explore
   - Bottom: Notifications (bell + unread badge via Zil), Appearance, Profile (account avatar)
  Geniş düzenin yan rayı: masaüstü ve tablet (Figma 18:555). Telefonda dock vardır (AltDock).
   - Üstte: Sohbetler (okunmamış rozeti), Alanlar, Keşfet
   - Altta: Bildirimler (Zil ile zil + okunmamış rozeti), Görünüm, Profil (hesap avatarı)
-->
<script lang="ts">
  import { kisayollar } from "../ayarDosyasi/kisayol.svelte";
  import { duzen } from "../durum/duzen.svelte";
  import { gezinme, type Sekme } from "../durum/gezinme.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { sifreleme } from "../durum/sifreleme.svelte";
  import { t } from "../i18n";
  import Avatar from "./Avatar.svelte";
  import Ikon, { type IkonAdi } from "./Ikon.svelte";
  import Zil from "./Zil.svelte";

  const ogeler: { sekme: Sekme; ikon: IkonAdi; etiket: "gezinme.sohbetler" | "gezinme.alanlar" }[] = [
    { sekme: "sohbetler", ikon: "sohbet", etiket: "gezinme.sohbetler" },
    { sekme: "alanlar", ikon: "izgara", etiket: "gezinme.alanlar" },
  ];
  /** The section that is already open folds its list away and brings it back; any other opens with it · Zaten açık olan bölüm listesini kaldırır, geri getirir; başkası listesiyle açılır */
  function sec(s: Sekme) {
    if (gezinme.sekme === s && !gezinme.benAlt && !gezinme.odaAyar && gezinme.acikOdaId) return duzen.degistir();
    gezinme.sekmeSec(s);
    duzen.listeGoster();
  }
  const harf = $derived((oturum.ben?.kullaniciId ?? "#").replace(/^@/, "").charAt(0).toUpperCase() || "#");
</script>

<nav class="ray" aria-label={t("gezinme.baslik")}>
  <div class="ust">
    {#each ogeler as o (o.sekme)}
      {@const aktif = gezinme.sekme === o.sekme && !gezinme.benAlt}
      <button class="oge" data-tanit={o.sekme} class:aktif aria-current={gezinme.sekme === o.sekme ? "page" : undefined} aria-label={t(o.etiket)} aria-expanded={gezinme.sekme === o.sekme && !!gezinme.acikOdaId ? !duzen.listeGizli : undefined} title={gezinme.sekme === o.sekme && gezinme.acikOdaId ? `${t(duzen.listeGizli ? "palet.komutListeGoster" : "palet.komutListeGizle")} (${kisayollar.yazi("liste", "Ctrl+B")})` : undefined} onclick={() => sec(o.sekme)}>
        <span class="hap">
          <span class="zemin-hap"></span>
          <span class="simge"><Ikon ad={o.ikon} boyut={22} dolu={aktif} /></span>
          {#if o.sekme === "sohbetler" && odalar.okunmamisOda > 0}<span class="rozet kose" aria-label={t("sohbetler.okunmamisSayi", { n: odalar.okunmamisOda })}>{odalar.okunmamisOda > 99 ? "99+" : odalar.okunmamisOda}</span>{/if}
        </span>
        <span class="etiket">{t(o.etiket)}</span>
      </button>
    {/each}
    <!-- Switches to the Explore directory section · Keşfet dizin bölümüne geçer -->
    <button
      class="oge"
      class:aktif={gezinme.sekme === "kesfet" && !gezinme.benAlt}
      aria-current={gezinme.sekme === "kesfet" ? "page" : undefined}
      aria-label={t("dock.kesfet")}
      data-tanit="kesfet"
      onclick={() => gezinme.sekmeSec("kesfet")}
    >
      <span class="hap">
        <span class="zemin-hap"></span>
        <span class="simge"><Ikon ad="pusula" boyut={22} dolu={gezinme.sekme === "kesfet" && !gezinme.benAlt} /></span>
      </span>
      <span class="etiket">{t("ray.kesfet")}</span>
    </button>
  </div>
  <div class="alt">
    <Zil ray />
    <button class="oge" aria-label={t("gorunum.baslik")} class:aktif={gezinme.benAlt === "gorunum"} onclick={() => gezinme.benAltAc("gorunum")}>
      <span class="hap"><span class="zemin-hap"></span><span class="simge"><Ikon ad="palet" boyut={22} dolu={gezinme.benAlt === "gorunum"} /></span></span>
      <span class="etiket">{t("ray.gorunum")}</span>
    </button>
    <button class="oge" class:aktif={gezinme.sekme === "ben" && gezinme.benAlt !== "gorunum"} aria-current={gezinme.sekme === "ben" ? "page" : undefined} aria-label={t("profil.baslik")} data-tanit="ayarlar" onclick={() => gezinme.sekmeSec("ben")}>
      <span class="hap">
        <span class="zemin-hap"></span>
        <span class="yuz"><Avatar {harf} boyut={26} mxc={oturum.profil?.avatarMxc ?? null} /></span>
        {#if sifreleme.noktaVar}<span class="nokta" role="img" aria-label={t("guvenlik.baslik")}></span>{/if}
      </span>
      <span class="etiket">{t("profil.baslik")}</span>
    </button>
  </div>
</nav>

<style>
  .ray {
    width: max(76px, 4.75rem); flex: none; display: flex; flex-direction: column; justify-content: space-between; align-items: center; gap: 8px;
    padding: 12px 0 calc(12px + env(safe-area-inset-bottom)); background: var(--panel-zemin); /* its own tone sets it apart; a line between it and the list was one too many (user, 2026-12-31) · onu kendi tonu ayırır; listeyle arasındaki çizgi fazlaydı (kullanıcı, 2026-12-31) */
    overflow-y: auto; overflow-x: hidden; scrollbar-width: none;
  }
  .ray::-webkit-scrollbar { display: none; }
  .ust, .alt { display: flex; flex-direction: column; align-items: center; gap: 4px; width: 100%; }
  .oge { width: 100%; min-height: 56px; padding: 0 2px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: var(--yazi-2); }
  .hap { position: relative; width: 56px; height: 32px; display: inline-flex; align-items: center; justify-content: center; }
  /* A quiet fade; it used to stretch sideways into place, which drew more attention than the change itself · Sessiz bir belirme; eskiden yana doğru esneyerek açılıyor, değişimin kendisinden çok göze batıyordu */
  .zemin-hap { position: absolute; inset: 0; border-radius: var(--kose-1); background: var(--ton); opacity: 0; transition: opacity var(--sure-hizli) linear; }
  .aktif .zemin-hap { opacity: 1; }
  @media (hover: hover) { .oge:not(.aktif):hover .zemin-hap { opacity: 1; background: var(--uzerine); } }
  .simge { position: relative; display: inline-flex; }
  .aktif .simge { color: var(--ton-ustu); }
  .yuz { position: relative; display: inline-flex; }
  .nokta { position: absolute; top: 2px; right: 10px; width: 8px; height: 8px; border-radius: 4px; background: var(--vurgu); border: 2px solid var(--yuzey-2); box-sizing: content-box; }
  /* The size of the strip's labels: the longest one ("Notifications") just fits. · Şeridin etiketleriyle aynı boy: en uzunu ("Notifications") tam sığar. */
  .etiket { font-size: var(--ray-yazi); line-height: 1.33; max-width: 100%; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .aktif { color: var(--yazi); }
  .aktif .etiket { font-weight: 600; }
</style>
