#!/bin/bash
# Instalación en un servidor nuevo con Debian 12 o Ubuntu 24.04 (alojado en la UE).
# Se ejecuta como root, una vez: bash deploy/instalar.sh ejemplo.es
# Es una receta: conviene leerla antes y ejecutarla con alguien al lado la primera vez.
# Para actualizar después: deploy/actualizar.sh
set -euo pipefail

DOMINIO="${1:?Uso: bash deploy/instalar.sh dominio.es}"
REPO="${REPO:-https://github.com/mrcsanchezjimenez-byte/valverde-cuenta.git}"

echo "== Sistema al día y actualizaciones de seguridad automáticas"
apt-get update
apt-get -y upgrade
apt-get -y install curl git ufw unattended-upgrades rclone debian-keyring debian-archive-keyring apt-transport-https gnupg
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "== Cortafuegos: solo SSH y web"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

echo "== Node 24"
if ! node -v 2>/dev/null | grep -q '^v24'; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get -y install nodejs
fi

echo "== Caddy (HTTPS automático)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update
  apt-get -y install caddy
fi

echo "== Usuario y carpetas"
id valverde >/dev/null 2>&1 || useradd --system --home /var/lib/valverde-cuenta --shell /usr/sbin/nologin valverde
install -d -o valverde -g valverde -m 700 /var/lib/valverde-cuenta /var/backups/valverde-cuenta
install -d -o root -g valverde -m 750 /etc/valverde-cuenta

echo "== Código"
if [ ! -d /opt/valverde-cuenta/.git ]; then
  git clone "$REPO" /opt/valverde-cuenta
fi
cd /opt/valverde-cuenta
git pull --ff-only
npm ci
npm run build:produccion
chown -R root:root /opt/valverde-cuenta

echo "== Configuración"
if [ ! -f /etc/valverde-cuenta/entorno ]; then
  sed "s/ejemplo\.es/$DOMINIO/g" deploy/entorno.ejemplo > /etc/valverde-cuenta/entorno
  sed -i "s|^VC_CLAVE=$|VC_CLAVE=$(openssl rand -base64 32)|" /etc/valverde-cuenta/entorno
  sed -i "s|^VC_CLAVE_COPIAS=$|VC_CLAVE_COPIAS=$(openssl rand -base64 32)|" /etc/valverde-cuenta/entorno
  CLAVES=$(VC_PRUEBAS=1 node -e "import('./servidor/config.ts').then(m => { const v = m.nuevasClavesVapid(); console.log(v.publica + ' ' + v.privada) })")
  sed -i "s|^VC_VAPID_PUBLICA=$|VC_VAPID_PUBLICA=${CLAVES% *}|; s|^VC_VAPID_PRIVADA=$|VC_VAPID_PRIVADA=${CLAVES#* }|" /etc/valverde-cuenta/entorno
  echo ">> Creado /etc/valverde-cuenta/entorno. Falta rellenar el correo (VC_SMTP_*)."
  echo ">> GUARDA AHORA VC_CLAVE_COPIAS en el gestor de contraseñas: sin ella no se abren las copias."
fi
chown root:valverde /etc/valverde-cuenta/entorno
chmod 640 /etc/valverde-cuenta/entorno

echo "== Servicios"
install -m 644 deploy/valverde-cuenta.service deploy/valverde-copias-fuera.service deploy/valverde-copias-fuera.timer /etc/systemd/system/
install -m 755 deploy/vc-admin /usr/local/bin/vc-admin
sed "s/ejemplo\.es/$DOMINIO/g" deploy/Caddyfile > /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl enable --now valverde-cuenta
systemctl reload caddy || systemctl restart caddy

echo
echo "Hecho. Siguientes pasos (docs/despliegue.md):"
echo "  1. Rellenar el correo en /etc/valverde-cuenta/entorno y: systemctl restart valverde-cuenta"
echo "  2. vc-admin comprobar"
echo "  3. vc-admin crear-direccion correo@… \"Nombre\"  (Pilar y Marcos)"
echo "  4. rclone config --config /etc/valverde-cuenta/rclone.conf  y  systemctl enable --now valverde-copias-fuera.timer"
echo "  5. vc-admin copia  y  vc-admin comprobar-copia"
