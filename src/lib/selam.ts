// Which greeting the clock asks for · Saate göre hangi selam
export type Vakit = "sabah" | "gun" | "aksam" | "gece";

export function vakit(saat: number): Vakit {
  if (saat >= 5 && saat < 11) return "sabah";
  if (saat >= 11 && saat < 17) return "gun";
  if (saat >= 17 && saat < 23) return "aksam";
  return "gece";
}

/** The sky over the scenery. Darkness comes earlier than "good night" does. · Manzaranın göğü. Karanlık, "iyi geceler"den önce çöker. */
export function gokyuzu(saat: number): Vakit {
  if (saat >= 20) return "gece";
  return vakit(saat);
}
