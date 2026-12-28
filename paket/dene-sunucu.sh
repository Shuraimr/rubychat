#!/usr/bin/env bash
# A small, empty Matrix server for the tests: on Linux itself, for Windows inside the machine's own Linux (WSL).
#   dene-sunucu.sh kur        installs it, then ends
#   dene-sunucu.sh calistir   runs it and stays in the foreground, prints HAZIR once two accounts exist
# Two parts, because a server started in one workflow step was gone in the next: the test starts it itself.
# Denemeler için küçük, boş bir Matrix sunucusu: Linux'ta doğrudan, Windows'ta makinenin kendi Linux'unda (WSL). "kur" kurup biter; "calistir" ön planda çalışır,
# iki hesap hazır olunca HAZIR yazar. İki parça, çünkü iş akışının bir adımında açılan sunucu sonraki adımda yok oluyordu: denemenin kendisi açar.
set -euo pipefail
if [ "${1:-}" = kur ]; then
export DEBIAN_FRONTEND=noninteractive
apt-get update -q > /dev/null && apt-get install -yq --no-install-recommends python3-venv curl > /dev/null
python3 -m venv /opt/s && /opt/s/bin/pip install -q matrix-synapse==1.167.1
mkdir -p /opt/veri && cd /opt/veri
/opt/s/bin/python -m synapse.app.homeserver --server-name deneme.yerel --config-path homeserver.yaml --generate-config --report-stats=no
cat >> homeserver.yaml <<'YAML'

rc_message: { per_second: 1000, burst_count: 1000 }
rc_login: { address: { per_second: 1000, burst_count: 1000 }, account: { per_second: 1000, burst_count: 1000 } }
YAML
exit 0
fi
cd /opt/veri
( until curl -sf http://localhost:8008/health; do sleep 1; done
  for ad in rakun ayse; do /opt/s/bin/register_new_matrix_user -u $ad -p deneme-parolasi --no-admin -c homeserver.yaml http://localhost:8008; done
  echo HAZIR ) &
exec /opt/s/bin/python -m synapse.app.homeserver --config-path homeserver.yaml
