<!--
  Everything that comes into the window from outside: files and folders dragged over it, and Ctrl+V. They go to the chat whose message box is on the
  screen, or to the chat of the file being edited. While files are being dragged the place that will take them says so.
  Pencereye dışarıdan gelen her şey: üstüne sürüklenen dosya ve klasörler, bir de Ctrl+V. Yazı kutusu ekranda olan sohbete ya da düzenlenen
  dosyanın sohbetine giderler. Dosya sürüklenirken onu alacak yer bunu söyler.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { dosyaSurukleniyor } from "../api/olaylar";
  import { gonderEkrani } from "../durum/gonderEkrani.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { perdeCik, perdeGir } from "../gecis";
  import { aktarilanlar, birakilanlar, yapistirilanlar } from "../medya/gelen";
  import { m } from "../medya/metin";
  import { masaustuLinux } from "../pano";
  import Ikon from "./Ikon.svelte";

  let yer = $state<{ oda: string; sol: number; ust: number; en: number; boy: number } | null>(null);
  /** The page itself started the drag (a selected text, a link) · Sürüklemeyi sayfanın kendisi başlattı (seçili yazı, bağlantı) */
  let icten = false;

  /** The chat that takes files now, or null: none is open, or something stands over its message box. · Şu an dosya alan sohbet; açık olan yoksa ya da yazı kutusunun üstünde bir şey duruyorsa null. */
  function hedef(): { odaId: string; alan: Element } | null {
    const duzenlenen = gonderEkrani.duzenlenen;
    const kart = duzenlenen && document.querySelector("[data-gonder-ekrani] > .kart");
    if (duzenlenen) return kart && { odaId: duzenlenen.odaId, alan: kart };
    const a = gonderEkrani.alici;
    if (!a?.yazma.isConnected) return null;
    const r = a.yazma.getBoundingClientRect();
    const ustteki = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return ustteki && a.yazma.contains(ustteki) ? { odaId: a.odaId, alan: a.yazma.closest(".oda") ?? a.yazma } : null;
  }

  /** WebKitGTK 2.52 does not say "Files" for a dragged file, only that there are addresses; GTK tells us what they are. · WebKitGTK 2.52 sürüklenen dosyaya "Files" demez, yalnızca adres olduğunu söyler; ne olduklarını GTK bildirir. */
  let gtkDosyasi = false;
  onMount(() => {
    if (!masaustuLinux) return;
    const birak = dosyaSurukleniyor((d) => (gtkDosyasi = d));
    return () => void birak.then((f) => f());
  });

  const dosyali = (e: DragEvent) => {
    const turler = e.dataTransfer?.types ?? [];
    return !icten && (turler.includes("Files") || (gtkDosyasi && turler.includes("text/uri-list")));
  };
  const yazilabilir = (e: Event) => e.target instanceof Element && !!e.target.closest("textarea, input, [contenteditable]");

  function surukleniyor(e: DragEvent) {
    if (!dosyali(e)) {
      // A link dropped on the page would open in place of the app. · Sayfaya bırakılan bağlantı uygulamanın yerine açılırdı.
      if (!yazilabilir(e)) e.preventDefault();
      return;
    }
    e.preventDefault();
    if (!yer) {
      const h = hedef();
      const r = h?.alan.getBoundingClientRect();
      if (h && r) yer = { oda: odalar.liste.find((o) => o.id === h.odaId)?.ad ?? "", sol: r.left, ust: r.top, en: r.width, boy: r.height };
    }
    e.dataTransfer!.dropEffect = yer ? "copy" : "none";
  }
  /** The element the drag entered last · Sürüklemenin en son girdiği öğe */
  let son: EventTarget | null = null;
  function girdi(e: DragEvent) {
    son = e.target;
    surukleniyor(e);
  }
  function ayrildi(e: DragEvent) {
    // Moving from one element to the next also "leaves", but the next one was entered first (WebKitGTK does not name it in `relatedTarget`).
    // Bir öğeden ötekine geçmek de "ayrılmaktır", ama ötekine daha önce girilmiştir (WebKitGTK onu `relatedTarget`ta söylemez).
    if (e.target === son) yer = null;
  }
  function birakildi(e: DragEvent) {
    // Not by `yer`: WebKitGTK sends a mouse move just before the drop, and that takes the layer away. · `yer`e bakılmaz: WebKitGTK bırakmadan hemen önce bir fare hareketi yollar, o da katmanı kaldırır.
    const h = hedef();
    yer = null;
    if (!dosyali(e)) {
      if (!yazilabilir(e)) e.preventDefault();
      return;
    }
    e.preventDefault();
    if (h) void gonderEkrani.tepsi(h.odaId).getir(birakilanlar(aktarilanlar(e.dataTransfer)));
  }

  let yapistirmaGeldi = false;
  async function yapistir(olay: ClipboardEvent | null) {
    const h = hedef();
    if (!h || (olay && yazilabilir(olay) && !h.alan.contains(olay.target as Node))) return;
    const v = olay?.clipboardData;
    const olaydan = aktarilanlar(v);
    const dosyaVar = olaydan.length > 0 || !!v?.types.includes("Files") || /^file:/m.test(v?.getData("text/uri-list") ?? "");
    if (!dosyaVar && (v?.getData("text/plain") || !masaustuLinux)) return;
    olay?.preventDefault();
    const n = await gonderEkrani.tepsi(h.odaId).getir(yapistirilanlar(olaydan));
    if (!n && dosyaVar) bildirim.goster(m("yapistirilamadi"), 3500, { tur: "hata" });
  }
  function tus(e: KeyboardEvent) {
    // WebKitGTK may fire no paste event at all for a picture: look at the clipboard ourselves. · WebKitGTK resim için hiç yapıştırma olayı vermeyebilir: panoya kendimiz bakarız.
    if (!masaustuLinux || e.key.toLowerCase() !== "v" || !e.ctrlKey || e.shiftKey || e.altKey || e.repeat) return;
    yapistirmaGeldi = false;
    setTimeout(() => !yapistirmaGeldi && void yapistir(null), 120);
  }
</script>

<svelte:window
  ondragstart={() => (icten = true)}
  ondragend={() => (icten = false)}
  ondragenter={girdi}
  ondragover={surukleniyor}
  ondragleave={ayrildi}
  ondrop={birakildi}
  onmousemove={() => yer && (yer = null)}
  onpaste={(e) => { yapistirmaGeldi = true; void yapistir(e); }}
  onkeydown={tus}
/>

{#if yer}
  <div class="birak" style:left="{yer.sol}px" style:top="{yer.ust}px" style:width="{yer.en}px" style:height="{yer.boy}px" in:perdeGir out:perdeCik>
    <div><Ikon ad="indir" boyut={28} /><strong>{m("birak", { oda: yer.oda })}</strong><span>{m("paketlenir")}</span></div>
  </div>
{/if}

<style>
  /* Never in the way of the drag itself · Sürüklemenin kendisine hiç engel olmaz */
  .birak { position: fixed; z-index: 155; pointer-events: none; display: grid; place-items: center; padding: 16px; background: color-mix(in srgb, var(--zemin) 62%, transparent); outline: 2px solid var(--vurgu); outline-offset: -8px; border-radius: var(--kose-2); }
  .birak div { display: grid; justify-items: center; gap: 6px; max-width: 22rem; padding: 20px 28px; text-align: center; color: var(--vurgu); background: var(--yuzey-ust); border-radius: var(--kose-3); box-shadow: var(--kat-2); }
  strong { color: var(--yazi); font-weight: 600; overflow-wrap: anywhere; }
  span { font-size: .8125rem; color: var(--yazi-2); }
</style>
