#!/usr/bin/env bash
# A small, empty Matrix server for the Windows test, inside the machine's own Linux (WSL). Stays in the foreground.
# Windows denemesi için küçük, boş bir Matrix sunucusu; makinenin kendi Linux'unda (WSL). Ön planda kalır.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -q > /dev/null && apt-get install -yq --no-install-recommends python3-venv curl > /dev/null
python3 -m venv /opt/s && /opt/s/bin/pip install -q matrix-synapse==1.167.1
mkdir -p /opt/veri && cd /opt/veri
/opt/s/bin/python -m synapse.app.homeserver --server-name deneme.yerel --config-path homeserver.yaml --generate-config --report-stats=no
cat >> homeserver.yaml <<'YAML'

rc_message: { per_second: 1000, burst_count: 1000 }
rc_login: { address: { per_second: 1000, burst_count: 1000 }, account: { per_second: 1000, burst_count: 1000 } }
YAML
( until curl -sf http://localhost:8008/health; do sleep 1; done
  for ad in rakun ayse; do /opt/s/bin/register_new_matrix_user -u $ad -p deneme-parolasi --no-admin -c homeserver.yaml http://localhost:8008; done
  echo HAZIR ) &
exec /opt/s/bin/python -m synapse.app.homeserver --config-path homeserver.yaml
