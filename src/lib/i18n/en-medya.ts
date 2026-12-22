// English strings: Own photo viewer and video/audio player (exact key parity with tr-medya.ts).
// İngilizce metinler (tr-medya.ts ile birebir aynı anahtarlar).
import type { trMedya } from "./tr-medya";

export const enMedya: Record<keyof typeof trMedya, string> = {
  "medya.oynat": "Play",
  "medya.duraklat": "Pause",
  "medya.tekrarOynat": "Replay",
  "medya.sesKapat": "Mute",
  "medya.sesAc": "Unmute",
  "medya.hiz": "Playback speed",
  "medya.hizSec": "Speed: {hiz}",
  "medya.tamEkran": "Fullscreen",
  "medya.tamEkranCik": "Exit fullscreen",
  "medya.pip": "Picture-in-picture",
  "medya.pipCik": "Exit picture-in-picture",
  "medya.sarmaCubugu": "Video position",
  "medya.sesCubugu": "Audio position",
  "medya.ileriAtla": "+{sn}s",
  "medya.geriAtla": "-{sn}s",
  "medya.yukleniyor": "Loading…",
  "medya.videoHata": "Couldn't play the video.",
  "medya.sesHata": "Couldn't play the audio.",
  "medya.resimHata": "Couldn't load the image.",
  "medya.tekrarDene": "Try again",
  "medya.indir": "Download",
  "medya.paylas": "Share",
  "medya.ilet": "Forward",
  "medya.paylasilamadi": "Couldn't share.",
  "medya.geri": "Close",
  "medya.onceki": "Previous",
  "medya.sonraki": "Next",
  "medya.gorsel": "Media viewer",
};
