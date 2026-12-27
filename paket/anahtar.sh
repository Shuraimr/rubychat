# Sourced by flatpak/depo.sh and paket/depo.sh: one key signs the Flatpak, dnf and apt addresses. Sets GNUPGHOME and IMZA (the fingerprint).
# flatpak/depo.sh ve paket/depo.sh içine alır: Flatpak, dnf ve apt adreslerini tek anahtar imzalar. GNUPGHOME ile IMZA'yı (parmak izi) verir.
#
# FLATPAK_ANAHTAR: the signing key (`gpg --export-secret-keys | base64`). Without it a key is made for this run: fine for a test, never for a release.
# ANAHTAR_SART=1: no key, no address; set whenever the result will be published.
# RUBYCHAT_ANAHTARLIK lets several runs share a key: an update must carry the same signature.
# FLATPAK_ANAHTAR: imza anahtarı (`gpg --export-secret-keys | base64`). Yoksa bu çalışmaya özel bir anahtar üretilir: denemeye yeter, sürüme asla.
# ANAHTAR_SART=1: anahtar yoksa adres de yok; sonuç yayınlanacaksa verilir.
# RUBYCHAT_ANAHTARLIK birkaç çalışmanın aynı anahtarı kullanmasını sağlar: güncelleme aynı imzayı taşımalı.
export GNUPGHOME=${RUBYCHAT_ANAHTARLIK:-$(mktemp -d)}
mkdir -p "$GNUPGHOME"; chmod 700 "$GNUPGHOME"
if ! gpg --batch --list-secret-keys --with-colons 2>/dev/null | grep -q '^fpr'; then
  if [ -n "${FLATPAK_ANAHTAR:-}" ]; then base64 -d <<< "$FLATPAK_ANAHTAR" | gpg --batch --quiet --import
  # A shared keyring without ANAHTAR_SART means a test, which publishes to this machine only. · ANAHTAR_SART'sız ortak anahtarlık deneme demektir; yalnızca bu makineye yayınlar.
  elif [ -n "${ANAHTAR_SART:-}" ] || { [ "${GITHUB_REF_TYPE:-}" = tag ] && [ -z "${RUBYCHAT_ANAHTARLIK:-}" ]; }; then echo "::error::FLATPAK_ANAHTAR sırrı yok: adres imzasız yayınlanamaz"; exit 1
  else gpg --batch --quiet --passphrase '' --quick-generate-key "rubychat (deneme)" rsa3072 sign never; fi
fi
IMZA=$(gpg --batch --list-secret-keys --with-colons | awk -F: '/^fpr/ { print $10; exit }')
