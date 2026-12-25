<!--
  Ben › Gizlilik: individual opt-in/opt-out switches for metadata stripping, file name hiding, private read receipts,
  outgoing typing indicators, and hiding online status. Each row states honestly what it hides and what it cannot hide,
  followed by the people I blocked and a plain note on what the Matrix protocol exposes to the server.
  Ben › Gizlilik: dosya üstverisi silme, dosya adı gizleme, gizli okundu bilgisi, giden yazıyor bildirimi ve çevrimiçi
  durumunu gizleme için ayrı ayrı anahtarlar. Her satır neyi sakladığını ve neyi saklayamadığını dürüstçe anlatır;
  altta engellediğim kişiler ve Matrix protokolünün sunucuya neleri gösterdiğine dair sade bir not yer alır.
-->
<script lang="ts">
  import { gizlilikAyarla } from "../api/komutlar";
  import Anahtar from "../bilesenler/Anahtar.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import EngellenenListesi from "../bilesenler/EngellenenListesi.svelte";
  import Gelismis from "../bilesenler/Gelismis.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { t } from "../i18n";

  let kenar = $state(false);

  /** Syncs the server-side privacy toggles (read receipts, typing, presence) to Rust right after a switch changes. */
  /** Sunucu tarafı gizlilik anahtarlarını (okundu, yazıyor, çevrimiçi) değişimden hemen sonra Rust'a iletir. */
  function sunucuGizliligiIlet() {
    void gizlilikAyarla({
      gizliOkundu: tercihler.d.gizlilikGizliOkundu,
      yaziyorKapat: tercihler.d.gizlilikYaziyorKapat,
      cevrimiciGizle: tercihler.d.gizlilikCevrimiciGizle,
    }).catch(() => {});
  }

  function degistir(
    anahtar: "gizlilikUstveriSil" | "gizlilikDosyaAdiGizle" | "gizlilikGizliOkundu" | "gizlilikYaziyorKapat" | "gizlilikCevrimiciGizle",
    deger: boolean,
  ) {
    tercihler.yaz(anahtar, deger);
    if (anahtar === "gizlilikGizliOkundu" || anahtar === "gizlilikYaziyorKapat" || anahtar === "gizlilikCevrimiciGizle") {
      sunucuGizliligiIlet();
    }
  }
</script>

<div class="ay-sayfa">
  <Baslik baslik={t("gizlilik.baslik")} geri={() => gezinme.benAltKapat()} {kenar} />
  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    <section class="ay-bolum">
      <h2>{t("gizlilik.bolumEtkinlik")}</h2>
      <div class="ay-kart">
        <div class="ay-satir">
          <span class="ay-simge"><Ikon ad="tikCift" boyut={20} /></span>
          <span class="ay-metin">
            <strong>{t("gizlilik.gizliOkundu")}</strong>
            <span>{t("gizlilik.gizliOkunduAlt")}</span>
          </span>
          <Anahtar
            acik={tercihler.d.gizlilikGizliOkundu}
            degis={(v) => degistir("gizlilikGizliOkundu", v)}
            etiket={t("gizlilik.gizliOkundu")}
          />
        </div>
        <div class="ay-satir">
          <span class="ay-simge"><Ikon ad="kalem" boyut={20} /></span>
          <span class="ay-metin">
            <strong>{t("gizlilik.yaziyorKapat")}</strong>
            <span>{t("gizlilik.yaziyorKapatAlt")}</span>
          </span>
          <Anahtar
            acik={tercihler.d.gizlilikYaziyorKapat}
            degis={(v) => degistir("gizlilikYaziyorKapat", v)}
            etiket={t("gizlilik.yaziyorKapat")}
          />
        </div>
        <div class="ay-satir">
          <span class="ay-simge"><Ikon ad="gozKapali" boyut={20} /></span>
          <span class="ay-metin">
            <strong>{t("gizlilik.cevrimiciGizle")}</strong>
            <span>{t("gizlilik.cevrimiciGizleAlt")}</span>
          </span>
          <Anahtar
            acik={tercihler.d.gizlilikCevrimiciGizle}
            degis={(v) => degistir("gizlilikCevrimiciGizle", v)}
            etiket={t("gizlilik.cevrimiciGizle")}
          />
        </div>
      </div>
    </section>

    <EngellenenListesi />

    <section class="ay-bolum ay-tam" aria-label={t("gizlilik.notBaslik")}>
      <div class="ay-kart govde not-kart">
        <span class="ay-simge"><Ikon ad="bilgi" boyut={20} /></span>
        <div class="not-govde">
          <strong>{t("gizlilik.notBaslik")}</strong>
          <p>{t("gizlilik.notMetin")}</p>
        </div>
      </div>
    </section>

    <Gelismis alt={t("gelismis.gizlilik")}>
      <section class="ay-bolum">
        <h2>{t("gizlilik.bolumMedya")}</h2>
        <div class="ay-kart">
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="galeri" boyut={20} /></span>
            <span class="ay-metin">
              <strong>{t("gizlilik.ustveriSil")}</strong>
              <span>{t("gizlilik.ustveriSilAlt")}</span>
            </span>
            <Anahtar
              acik={tercihler.d.gizlilikUstveriSil}
              degis={(v) => degistir("gizlilikUstveriSil", v)}
              etiket={t("gizlilik.ustveriSil")}
            />
          </div>
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="dosya" boyut={20} /></span>
            <span class="ay-metin">
              <strong>{t("gizlilik.dosyaAdiGizle")}</strong>
              <span>{t("gizlilik.dosyaAdiGizleAlt")}</span>
            </span>
            <Anahtar
              acik={tercihler.d.gizlilikDosyaAdiGizle}
              degis={(v) => degistir("gizlilikDosyaAdiGizle", v)}
              etiket={t("gizlilik.dosyaAdiGizle")}
            />
          </div>
        </div>
      </section>
    </Gelismis>
  </div>
</div>

<style>
  .not-kart {
    display: flex;
    align-items: flex-start;
    gap: 1rem;
  }
  .not-govde {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 4px;
  }
  .not-govde strong {
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--yazi);
    line-height: 1.3;
  }
  .not-govde p {
    margin: 0;
    font-size: 0.8125rem;
    line-height: 1.45;
    color: var(--yazi-2);
    overflow-wrap: anywhere;
  }
</style>
