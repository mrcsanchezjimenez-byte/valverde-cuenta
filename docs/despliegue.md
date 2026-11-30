# Puesta en marcha en un servidor

Todo lo necesario está en `deploy/`. Hace falta haber decidido antes:

1. **Nombre y dominio.** Van dentro de los QR de las placas, así que no se cambian después.
2. **Alojamiento en la UE**: un servidor pequeño con Debian 12 o Ubuntu 24.04 (2 GB de memoria bastan, unos 5 €/mes). Por ejemplo Hetzner (Alemania), OVHcloud o Scaleway (Francia), o Clouding (España).
3. **Proveedor de correo europeo** con SMTP, por ejemplo Brevo, Mailjet o Scaleway TEM. En el dominio hay que configurar SPF, DKIM y DMARC (el proveedor da los registros).
4. **Almacenamiento para las copias fuera del servidor**, en otra empresa o en otro centro de datos de la UE. Las copias ya van cifradas.

## Cómo queda

```
Internet ──HTTPS──▶ Caddy (puertos 80/443, certificado automático)
                     ├─ /            → la app web (archivos de dist/)
                     └─ /api, /gestion, /.well-known → servidor Node (solo en 127.0.0.1:8787)
                                                      └─ /var/lib/valverde-cuenta (datos)
                                                      └─ /var/backups/valverde-cuenta (copias cifradas, 3:00)
                                                           └─ rclone (4:15) → almacenamiento fuera
```

- El servidor de Node se ejecuta con un usuario propio (`valverde`) y systemd le impide escribir fuera de sus dos carpetas.
- El cortafuegos solo deja pasar SSH y web, y las actualizaciones de seguridad del sistema se instalan solas.

## Instalar

En el servidor, como root:

```
git clone https://github.com/mrcsanchezjimenez-byte/valverde-cuenta.git /opt/valverde-cuenta
bash /opt/valverde-cuenta/deploy/instalar.sh el-dominio.es
```

Antes, el dominio tiene que apuntar a la IP del servidor (registros A y AAAA), para que Caddy pueda sacar el certificado.

El guion crea `/etc/valverde-cuenta/entorno` con las claves generadas. Después:

1. **Guardar `VC_CLAVE_COPIAS`** en el gestor de contraseñas de Pilar y en el de Marcos. Sin ella no se puede abrir ninguna copia.
2. Rellenar el correo (`VC_SMTP_*`) y `systemctl restart valverde-cuenta`.
3. `vc-admin comprobar`: no debe quedar ninguna ✖.
4. Crear las cuentas de dirección: `vc-admin crear-direccion correo@… "Pilar …"`. El enlace para poner la contraseña llega en la consola.
5. Copias fuera:
   - `rclone config --config /etc/valverde-cuenta/rclone.conf`, con un remoto llamado `copias-fuera`.
   - `systemctl enable --now valverde-copias-fuera.timer`.
6. Probar las copias: `vc-admin copia` y luego `vc-admin comprobar-copia`.
7. Vigilancia: dar de alta en un servicio de vigilancia (hay gratuitos) dos direcciones:
   - `https://el-dominio.es/api/salud`: avisa si el servidor se cae.
   - `https://el-dominio.es/api/salud/copias`: avisa si no hay copia de las últimas 36 horas.

## Actualizar

```
sudo bash /opt/valverde-cuenta/deploy/actualizar.sh
```

El guion hace cuatro cosas:

1. Hace una copia antes de tocar nada.
2. Baja lo último de `main`, compila y pasa las pruebas.
3. Reinicia el servidor. Los cambios de la base de datos se aplican solos al arrancar.
4. Comprueba que responde. Si algo falla, dice cómo volver atrás.

## Copias de seguridad

- **Qué se guarda**: la base de datos y todos los archivos (fotos, audios, imágenes), en un solo fichero cifrado (`.vccopia`).
- **Cuándo**: una al día, a partir de las 3:00.
- **Cuántas**: se quedan las 14 últimas y, de antes, una por mes durante un año. A las 4:15 se suben fuera del servidor.

| Orden | Para qué |
|---|---|
| `vc-admin copias` | Ver las copias que hay |
| `vc-admin copia` | Hacer una ahora |
| `vc-admin comprobar-copia [fichero]` | Abrirla en una carpeta temporal y revisar la base de datos. Conviene hacerlo **una vez al mes** con una copia bajada de fuera |
| `vc-admin restaurar fichero carpeta-nueva` | Descifrarla en una carpeta nueva. Nunca pisa los datos en uso |

### Recuperar después de un desastre

Por ejemplo, si el servidor se ha perdido o los datos se han estropeado:

1. Si el servidor es nuevo, instalarlo como arriba, poniendo en `entorno` **la misma `VC_CLAVE_COPIAS`** y las mismas claves VAPID que antes (están en el gestor de contraseñas).
2. Bajar la última copia de fuera: `rclone copy copias-fuera:valverde-cuenta-copias/<fichero> /tmp/ --config …`.
3. `systemctl stop valverde-cuenta`
4. `vc-admin restaurar /tmp/<fichero> /var/lib/valverde-cuenta-restaurada`
5. Mover la carpeta vieja a un lado y poner la restaurada en su sitio:

   ```
   mv /var/lib/valverde-cuenta /var/lib/valverde-cuenta-vieja
   mv /var/lib/valverde-cuenta-restaurada /var/lib/valverde-cuenta
   chown -R valverde:valverde /var/lib/valverde-cuenta
   ```

6. `systemctl start valverde-cuenta` y `vc-admin comprobar`.

Si la `VC_CLAVE` del servidor ya no es la misma, quien tenga doble factor tendrá que volver a activarlo (`vc-admin quitar-2fa correo`). Lo demás funciona igual.

## La app nativa contra este servidor

En `.env.nativa`, poner `VITE_API=https://el-dominio.es`, `VITE_URL_PUBLICA` y `VITE_URL_GESTION`, y compilar con `npm run nativa`. Los pasos de los avisos y los enlaces universales están en [app-nativa.md](app-nativa.md).
