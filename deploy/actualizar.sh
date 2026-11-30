#!/bin/bash
# Actualizar el servidor con lo último de main: sudo bash /opt/valverde-cuenta/deploy/actualizar.sh
# Antes hace una copia, por si hubiera que volver atrás.
set -euo pipefail
cd /opt/valverde-cuenta

echo "== Copia antes de actualizar"
vc-admin copia

echo "== Código nuevo"
ANTES=$(git rev-parse HEAD)
git pull --ff-only
npm ci
npm run build:produccion
npm test

echo "== Reinicio (las migraciones de la base de datos se aplican solas al arrancar)"
systemctl restart valverde-cuenta
sleep 3
if curl -fsS http://127.0.0.1:8787/api/salud >/dev/null; then
  echo "Actualizado de ${ANTES:0:7} a $(git rev-parse --short HEAD)."
else
  echo "¡El servidor no responde! Mira: journalctl -u valverde-cuenta -n 50"
  echo "Para volver atrás: git checkout $ANTES && npm ci && npm run build:produccion && systemctl restart valverde-cuenta"
  echo "(si la base de datos ya se migró, restaura la copia de antes: docs/despliegue.md)"
  exit 1
fi
