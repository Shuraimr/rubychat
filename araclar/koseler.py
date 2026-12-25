"""Finds corner radii written by hand and turns them into the steps of tokens.css (--kose-0..4, --kose-oran for em sizes).
Run without arguments it only reports (npm test does the same); with --yaz it rewrites.
Elle yazılmış köşe yarıçaplarını bulur ve tokens.css basamaklarına çevirir (--kose-0..4, em ölçüleri için --kose-oran).
Bağımsız değişkensiz yalnızca bildirir (npm test de bakar); --yaz ile değiştirir."""
import pathlib, re, sys

KOK = pathlib.Path(__file__).resolve().parent.parent / "src"
KURAL = re.compile(r"(border(?:-(?:top|bottom)-(?:left|right))?-radius:\s*)([^;}{\n]+)")
OLCU = re.compile(r"(?<![\w.(-])(\d*\.?\d+)(px|rem|em)\b")


def basamak(sayi: str, birim: str, kural: str) -> str:
    n = float(sayi)
    if birim == "em":
        return f"calc({sayi}em * var(--kose-oran))" if n >= 0.3 else f"{sayi}em"
    px = n * 16 if birim == "rem" else n
    # Small marks keep their own shape and so do the fully round ones · Küçük işaretler ve tam yuvarlak olanlar kendi biçiminde kalır
    if px < 5 or px > 99:
        return sayi + birim
    if px > 25:
        return f"calc({sayi}{birim} * var(--kose-oran))"
    if px < 8:
        return "var(--kose-0)"
    if px < 12:
        return "var(--kose-1)"
    if px < 15 or (px == 22 and "min-height: 44px" in kural):
        return "var(--kose-2)"
    return "var(--kose-3)" if px < 20 else "var(--kose-4)"


def main() -> int:
    yaz, kalan = "--yaz" in sys.argv, 0
    for yol in sorted([*KOK.rglob("*.svelte"), *KOK.rglob("*.css")]):
        metin = yol.read_text()

        def degistir(m: re.Match) -> str:
            if "calc(" in m[2]:
                return m[0]
            bas = metin.rfind("{", 0, m.start())
            kural = metin[bas : metin.find("}", m.start())]
            return m[1] + OLCU.sub(lambda o: basamak(o[1], o[2], kural), m[2])

        yeni = KURAL.sub(degistir, metin)
        if yeni != metin:
            kalan += 1
            print(yol.relative_to(KOK.parent))
            if yaz:
                yol.write_text(yeni)
    return 1 if kalan and not yaz else 0


if __name__ == "__main__":
    sys.exit(main())
