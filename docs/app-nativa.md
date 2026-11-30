# App nativa y avisos al móvil

La app de Android e iPhone es la misma app web, empaquetada con **Capacitor 8**. Las carpetas `android/` e `ios/` son los proyectos nativos: se abren con Android Studio y con Xcode.

## Compilar

| Orden | Qué hace |
|---|---|
| `npm run nativa:demo` | App con los datos ficticios de la demostración, sin servidor. Sirve para probarla en un móvil desde ya. |
| `npm run nativa` | App conectada al servidor de verdad (lee `.env.nativa`). No sirve hasta tener dominio y servidor (fase 5). |
| `npm run nativa:android` | Abre el proyecto en Android Studio. |
| `npm run nativa:ios` | Abre el proyecto en Xcode (solo en un Mac). |

Hace falta:

- **Android**: Android Studio, que ya trae el JDK. Con el móvil conectado por USB (y la depuración USB activada) se pulsa ▶ y la app se instala.
- **iPhone**: un Mac con Xcode. Sin cuenta de pago de Apple se puede instalar en un iPhone propio durante 7 días.

Después de cambiar algo de la app, hay que volver a compilar (`npm run nativa:demo` o `npm run nativa`), que copia la web a los dos proyectos.

Los iconos y las pantallas de carga se generan con `python scripts/iconos_nativos.py`, con el mismo banderín que la web.

## Qué hace distinto la app nativa

- **Compartir**: abre el menú del móvil, con enlace a la web pública (que abre la app si está instalada).
- **Calendario**: el evento se comparte como archivo y el móvil ofrece abrirlo con su calendario.
- **Ubicación** (yincana): con el permiso del móvil, solo mientras se usa la app.
- **Recordatorios**: 2 horas antes de lo que tienes guardado o donde estás apuntado. Se programan en el propio móvil, sin servidor.
- **Avisos** del servidor (ver abajo).
- **Enlaces** `valverdecuenta://evento/abc` abren la app en esa pantalla. Android: el botón «atrás» funciona como se espera.

## Avisos al móvil

Cada persona elige en la pantalla **Avisos** qué quiere recibir. No hace falta cuenta, ni nombre, ni correo.

| Aviso | Cuándo sale |
|---|---|
| Este finde en Valverde | Los viernes a partir de las 10:00, si hay planes de viernes a domingo |
| Planes nuevos de quien sigues | Al publicar un evento de una asociación que sigues |
| Cambios en tus planes | Si cambia el día, la hora o el sitio de algo guardado o donde estás apuntado, o se cancela o se retira |
| Avisos importantes | Los manda dirección desde el panel (como mucho 3 al día) |

Normas que aplica el servidor:

- **Nunca publicidad.** No existe ese tipo de aviso y los comercios no pueden mandar nada.
- **De 22:00 a 9:00 no sale nada**; espera a la mañana. Solo se adelanta un cambio en algo que empieza en menos de 14 horas.
- Como mucho **3 avisos normales al día** por dispositivo (los cambios y los importantes no cuentan).
- Un dispositivo que no abre la app en **13 meses** se borra.

### Cómo llegan

| Dónde | Servicio | Estado |
|---|---|---|
| Navegador y app instalada desde la web | Web Push (cifrado de extremo a extremo y firma VAPID) | Funciona ya. En iPhone, solo con la web añadida a la pantalla de inicio |
| Android | Firebase Cloud Messaging | Pendiente: hace falta el proyecto de Firebase |
| iPhone (app nativa) | APNs de Apple | Pendiente: hace falta la cuenta de Apple Developer |

El servidor manda los avisos él mismo, sin librerías de terceros (`servidor/avisos/canales.ts`). Lo que viaja es solo el título, el texto y la pantalla que se abre.

### Poner en marcha cada canal

**Navegador.** En local las claves VAPID se crean solas en `.env`. En producción hay que ponerlas a mano:

```
VC_VAPID_PUBLICA=...
VC_VAPID_PRIVADA=...
VC_VAPID_CONTACTO=mailto:avisos@el-dominio.es
```

Se generan con `VC_PRUEBAS=1 node -e "import('./servidor/config.ts').then(m => console.log(m.nuevasClavesVapid()))"`. **No se cambian nunca**: si cambian, todos los navegadores apuntados dejan de recibir avisos.

**Android (Firebase).**

1. Crear un proyecto en la consola de Firebase (gratis) y añadir una app Android con el identificador `es.valverdecuenta.app`.
2. Descargar `google-services.json` y dejarlo en `android/app/`. Está fuera del repositorio.
3. En «Cuentas de servicio», generar una clave privada (un JSON). Guardarla en el servidor, fuera del repositorio, y poner su ruta en `VC_FCM_CUENTA`.
4. En `.env.nativa`, poner `VITE_AVISOS_ANDROID=1` y volver a compilar.

**iPhone (Apple).**

1. En la cuenta de Apple Developer, crear una clave de APNs (archivo `.p8`).
2. En el servidor, rellenar `VC_APNS_CLAVE` (ruta al `.p8`), `VC_APNS_ID_CLAVE`, `VC_APNS_EQUIPO` y `VC_APNS_TEMA=es.valverdecuenta.app`. Para las pruebas con Xcode, `VC_APNS_PRUEBAS=1`.
3. En Xcode, en «Signing & Capabilities», añadir **Push Notifications**.

El panel («Avisos al móvil») enseña qué canales están funcionando.

## Antes de publicar en las tiendas (fase 5)

- **Nombre e identificador.** `es.valverdecuenta.app` es provisional. **No se puede cambiar** una vez publicada la app: hay que decidirlo con el nombre definitivo.
- **Dominio y servidor.** Hay que poner sus direcciones en `.env.nativa` (`VITE_API`, `VITE_URL_PUBLICA`, `VITE_URL_GESTION`).
- **Enlaces universales.** Hacen que un enlace `https://` del dominio abra la app. Hacen falta tres cosas:
  - `assetlinks.json` (Android) y `apple-app-site-association` (Apple), en `/.well-known/` del dominio. Los publica el propio servidor en cuanto se ponen `VC_ANDROID_HUELLAS` y `VC_APPLE_EQUIPO`.
  - El `intent-filter` con `autoVerify` en `AndroidManifest.xml`.
  - «Associated Domains» en Xcode.
- **Cuentas de desarrollador:**
  - Google Play: 25 € una vez. Con cuenta personal hay que pasar una prueba cerrada con 12 personas durante 14 días.
  - Apple: 99 €/año. Como autónomos, la cuenta sería individual y en la tienda saldría el nombre de quien la abra.
- **Firma de Android**: la clave de subida (`.jks`) se guarda fuera del repositorio y con copia. Si se pierde, hay que pedírsela a Google.
- **Fichas de las tiendas** (privacidad):
  - No se recogen datos personales para seguimiento ni publicidad.
  - La ubicación se usa solo en el móvil.
  - La dirección de avisos sirve solo para mandar los avisos elegidos.
  - Las inscripciones (nombre y teléfono o correo) son para el organizador y se borran un mes después del evento.
