// Worker: runs one picture job at a time off the page (resimIsi.ts hands them out). · İşçi: resim işlerini sayfanın dışında, birer birer yapar (işleri resimIsi.ts verir).
import { resimIsiYap, type ResimIstegi } from "./resim";

self.onmessage = async (e: MessageEvent<ResimIstegi>) => {
  try {
    self.postMessage({ sonuc: await resimIsiYap(e.data) });
  } catch (h) {
    self.postMessage({ hata: String(h) });
  }
};
