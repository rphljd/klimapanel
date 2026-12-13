#!/usr/bin/env bash
# Alternative zu Docker: Home Assistant Core direkt aus einem Python-venv starten.
#   python3 -m venv .venv && .venv/bin/pip install homeassistant
#   HASS=.venv/bin/hass dev/run-local.sh      danach: node dev/setup.mjs
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$here/ha-config/custom_components"
ln -sfn "$here/../custom_components/klimapanel" "$here/ha-config/custom_components/klimapanel"
KLIMAPANEL_DEV=1 TZ=Europe/Zurich exec "${HASS:-hass}" -c "$here/ha-config"
