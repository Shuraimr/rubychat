// Shortcuts of the person's own, from [keys] in the settings file. Kept apart from klavyeKisayol.svelte.ts so the file can be read at start without
// loading the whole keyboard.
// Kişinin kendi kısayolları, ayar dosyasındaki [keys] bölümünden. Dosya açılışta bütün klavye yüklenmeden okunabilsin diye
// klavyeKisayol.svelte.ts'ten ayrı durur.
export interface Kombo {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  /** Lowercase `e.key`, or `e.code` for Space · Küçük harfli `e.key` ya da boşluk için `e.code` */
  tus: string;
  /** As it is shown: "Ctrl+Space" · Gösterildiği gibi: "Ctrl+Space" */
  yazi: string;
}

const ADLI: Record<string, [tus: string, yazi: string]> = { space: ["Space", "Space"], enter: ["enter", "Enter"] };

/** "ctrl + shift + k" → the combination; null when it is none we can take. Without Ctrl or Alt only F keys pass: a bare letter would swallow typing.
 *  "ctrl + shift + k" → bileşim; alabileceğimiz bir şey değilse null. Ctrl ya da Alt'sız yalnızca F tuşları geçer: düz harf, yazıyı yutardı. */
export function komboOku(ham: string): Kombo | null {
  const parca = ham.split("+").map((x) => x.trim());
  const son = parca.pop() ?? "";
  const on = new Set(parca.map((x) => x.toLowerCase()));
  if (on.size !== parca.length || [...on].some((x) => x !== "ctrl" && x !== "shift" && x !== "alt")) return null;
  const f = /^f([1-9]|1[0-2])$/i.test(son);
  const adli = Object.hasOwn(ADLI, son.toLowerCase()) ? ADLI[son.toLowerCase()] : null;
  if (!f && !adli && !/^[\p{L}\p{N}/.,;-]$/u.test(son)) return null;
  const ctrl = on.has("ctrl");
  const alt = on.has("alt");
  // Ctrl+Alt is AltGr on many keyboards: it writes @ and [ · Ctrl+Alt birçok klavyede AltGr'dir: @ ve [ yazar
  if ((ctrl && alt) || (!ctrl && !alt && !f)) return null;
  const [tus, ad] = adli ?? [son.toLowerCase(), son.toUpperCase()];
  return { ctrl, shift: on.has("shift"), alt, tus, yazi: [ctrl && "Ctrl", alt && "Alt", on.has("shift") && "Shift", ad].filter(Boolean).join("+") };
}

export const komboUyar = (k: Kombo, e: KeyboardEvent): boolean =>
  e.ctrlKey === k.ctrl && e.altKey === k.alt && e.shiftKey === k.shift && !e.metaKey && (k.tus === "Space" ? e.code === "Space" : e.key.toLowerCase() === k.tus);

class Kisayollar {
  /** Command id → its key · Komut kimliği → tuşu */
  tuslar = $state.raw<Readonly<Record<string, Kombo>>>({});

  /** The key of a command as shown on screen · Bir komutun ekranda gösterilen tuşu */
  yazi(id: string, varsayilan: string): string {
    return this.tuslar[id]?.yazi ?? varsayilan;
  }
  /** One of the person's own shortcuts was pressed · Kişinin kendi kısayollarından birine basıldı */
  ozelMi(e: KeyboardEvent): boolean {
    return Object.values(this.tuslar).some((k) => komboUyar(k, e));
  }
}
export const kisayollar = new Kisayollar();
