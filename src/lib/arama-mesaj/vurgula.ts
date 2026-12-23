// Scroll a message row into the middle of the timeline and tint its bubble for a moment so the user sees which message matched.
// Bir mesaj satırını zaman çizelgesinin ortasına kaydır ve balonunu bir an renklendir; kullanıcı eşleşen mesajı görsün.

export function satiriBul(olayId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-olay-id="${CSS.escape(olayId)}"]`);
}

/** The bubble itself takes the accent tone for a moment, then goes back (styles: temel.css, `data-vardi`). Nothing is laid over the text.
 *  Balonun kendisi bir an vurgu tonunu alır, sonra eski rengine döner (stil: temel.css, `data-vardi`). Yazının üstüne bir şey binmez. */
export function vurgula(el: HTMLElement) {
  const an = String(performance.now());
  el.dataset.vardi = "geldi";
  el.dataset.vardiAn = an;
  // Landed on again meanwhile: the later one clears it · Bu arada yeniden varıldıysa: sonraki temizler
  const sonra = (ms: number, yap: () => void) => setTimeout(() => el.dataset.vardiAn === an && yap(), ms);
  sonra(1100, () => (el.dataset.vardi = "gidiyor"));
  sonra(1700, () => {
    delete el.dataset.vardi;
    delete el.dataset.vardiAn;
  });
}

// The index folds Turkish letters (ş→s, ı→i, ...), so "sik" finds "şık"; the highlight must match the same way or a found message
// shows no highlight at all. Each letter becomes a class of its folded variants.
// Dizin Türkçe harfleri katlar (ş→s, ı→i, ...); "sik" "şık"ı bulur. Vurgu da aynı biçimde eşleşmeli, yoksa bulunan mesajda hiç vurgu
// görünmez. Her harf, katlanmış biçimlerinin sınıfına dönüşür.
const KATLAMA: Record<string, string> = {
  c: "cçÇ", ç: "cçÇ", g: "gğĞ", ğ: "gğĞ", i: "iıİI", ı: "iıİI", o: "oöÖ", ö: "oöÖ", s: "sşŞ", ş: "sşŞ", u: "uüÜ", ü: "uüÜ",
};
export function katlamaDeseni(kelime: string): string {
  let d = "";
  for (const h of kelime.toLocaleLowerCase("tr")) {
    const k = KATLAMA[h];
    d += k ? `[${k}${h.toLocaleUpperCase("en")}]` : h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return d;
}
