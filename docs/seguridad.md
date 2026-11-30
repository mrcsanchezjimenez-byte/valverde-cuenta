# Seguridad

Qué protege hoy el sistema y qué queda para la puesta en marcha. Todo lo marcado con (✓ prueba) se comprueba en `npm test`.

## Cuentas y acceso

- **Contraseñas** guardadas con scrypt: cada una con su sal, nunca en claro (✓ prueba).
  - Mínimo 12 caracteres.
  - Se rechazan las muy repetitivas, las que contienen el correo y las obvias.
- **Doble factor** (código de 6 cifras de una app de autenticación):
  - Obligatorio para dirección; no se entra al panel sin él (✓ prueba).
  - Opcional para entidades.
  - El secreto se guarda **cifrado** con la clave del servidor (✓ prueba).
  - Un código no vale dos veces.
- **Intentos fallidos**: con 5 seguidos, la cuenta se bloquea 15 minutos (✓ prueba). Además hay un límite por conexión.
  - Mismo mensaje si el correo no existe o si la contraseña está mal, para no revelar qué correos tienen cuenta (✓ prueba).
  - «He olvidado mi contraseña» responde siempre igual (✓ prueba).
- **Sesiones**:
  - Cookie `HttpOnly`, `SameSite=Strict` y, en producción, `Secure` con prefijo `__Host-` (✓ prueba).
  - En la base de datos solo se guarda la huella de la sesión, no la sesión.
  - Dirección: 12 h como máximo y se cierra tras 2 h sin uso. Entidades: 30 días. Comercios: 30 días, y se cierra tras 14 días sin uso.
  - Cerrar sesión la invalida en el servidor (✓ prueba).
  - Cambiar la contraseña o activar el doble factor cierra las demás sesiones abiertas.
  - Suspender una entidad la echa al momento (✓ prueba).
- **Enlaces por correo** (confirmar correo, poner contraseña):
  - Son de un solo uso (✓ prueba) y caducan: 48 h para confirmar, 1 h para cambiar la contraseña, 24 h para las cuentas nuevas de dirección.
  - Van en la parte del enlace que no llega a los servidores.
- Las **cuentas de dirección** solo se crean desde la consola del servidor, no desde la web.

## Permisos

- Cada entidad solo ve y toca sus eventos. Si pide uno ajeno, recibe «no existe», sin pistas (✓ prueba).
- Una entidad no entra en el panel de dirección (✓ prueba).
- Un comercio solo ve y toca su ficha y sus ofertas, y no entra en dirección (✓ prueba).
- Los cambios de un comercio ya publicado no salen hasta que dirección los aprueba (✓ prueba).
- Lo de pago lo decide el servidor según el plan en vigor: sin plan solo sale la ficha básica, aunque el comercio haya rellenado más (✓ prueba).
- Las ofertas necesitan plan y aprobación de dirección (✓ prueba).
- Solo una entidad verificada puede mandar eventos a revisión (✓ prueba).
- La agenda pública solo muestra lo publicado, sin datos internos como motivos, notas o estados (✓ prueba).

## Ataques desde otras webs

- Toda escritura exige JSON y una cabecera propia que un formulario de otra web no puede poner, y se rechaza si viene de otro origen (✓ prueba).
- Cabeceras de seguridad en todas las respuestas:
  - Política de contenido estricta (CSP), que solo deja cargar lo propio.
  - Prohibido mostrar el panel dentro de otra web.
  - Sin adivinar tipos de archivo.
  - HSTS en producción (✓ prueba).
- La lectura pública de la agenda está abierta a cualquier origen, pero sin cookies (✓ prueba).

## Datos que llegan

- Todo se valida en el servidor:
  - Longitudes máximas y campos permitidos: lo que sobra se rechaza.
  - Fechas coherentes; un evento ya terminado no se manda a revisión.
  - El lugar tiene que estar a menos de 35 km de Valverde.
  - Los enlaces solo pueden ser `http(s)` (✓ prueba).
- Límite de tamaño de las peticiones. Límite de altas y de envíos por hora.
- Consultas a la base de datos siempre con parámetros: no se puede inyectar SQL.
- React escapa todo el texto: lo que escribe una entidad no se puede ejecutar como código.

## Datos de la gente y archivos

- **Inscripciones**:
  - Nombre y un teléfono o correo, nada más.
  - Las ve solo la entidad que organiza (y dirección en solo lectura).
  - Se borran solas un mes después del evento.
  - El código para cancelar se guarda solo como huella. Hay campo trampa y límites contra robots y abusos (✓ prueba).
- **Historias**:
  - Los datos de contacto nunca salen en la parte pública (✓ prueba).
  - Los permisos aceptados quedan guardados con fecha y versión del texto.
  - Borrar una historia elimina también sus archivos del disco (✓ prueba).
- **Fotos y audios**:
  - El tipo se decide por los bytes del archivo, no por su nombre (✓ prueba).
  - A las fotos se les quitan ubicación y demás metadatos (✓ prueba).
  - Se guardan con nombre aleatorio fuera de la carpeta pública y solo se sirven si están aprobadas (✓ prueba).
  - Límites de tamaño por archivo y por envío.
- **Escaneos de las placas**: solo se cuenta el número por día, sin nada que identifique a quien escanea.
- **Visitas a las fichas de comercio**: igual, solo el número por día. Una misma conexión cuenta una vez cada media hora (✓ prueba).
- **Comercios**: el NIF y la persona de contacto solo los ve dirección; nunca salen en la app.
- **Micrófono**: solo lo puede pedir el propio panel (modo entrevista); en el resto de páginas del servidor está bloqueado.
- **Avisos al móvil**:
  - No se guarda nada de la persona: solo la dirección de avisos de su dispositivo, lo que ha elegido, a quién sigue y qué eventos tiene guardados.
  - Para cambiar las preferencias o darse de baja hace falta un secreto que se queda en el dispositivo. En el servidor solo se guarda su huella (✓ prueba).
  - Los avisos web van **cifrados para ese navegador** (RFC 8291): ni Google, ni Mozilla, ni Apple pueden leerlos (✓ prueba).
  - Solo se admiten los servicios de avisos de los navegadores. Así nadie puede usar el servidor para hacer peticiones a otras direcciones, por ejemplo a la red interna (✓ prueba).
  - Si un dispositivo ya no existe o quita el permiso, se borra al momento (✓ prueba). Si no abre la app en 13 meses, también.
  - Los avisos importantes solo los manda dirección, como mucho 3 al día, y quedan en el registro (✓ prueba). Los comercios no pueden mandar avisos.

## Registro de actividad

Cada entrada, intento fallido, alta, aprobación, rechazo y cambio queda apuntado con fecha, persona e IP. Dirección lo ve en el panel («Actividad»), con las alertas resaltadas, y no se puede borrar desde la web.

## Secretos

- `.env` contiene `VC_CLAVE`, la clave que cifra los secretos del doble factor. En local se crea sola. En producción la pone quien despliega y **nunca** se genera sola. Si se pierde, hay que reiniciar el doble factor de todos con `npm run admin -- quitar-2fa`.
- `.env` y `servidor/datos/` están fuera del repositorio.
- Las claves de los avisos (VAPID, la cuenta de servicio de Firebase y la clave `.p8` de Apple) van también en `.env` o en archivos fuera del repositorio. Lo mismo `google-services.json` y la clave de firma de Android (`.jks`): el `.gitignore` los excluye.
- Las claves VAPID no se cambian nunca: si cambian, los navegadores apuntados dejan de recibir avisos.

## Producción

Preparado en `deploy/` y explicado en [despliegue.md](despliegue.md):

- HTTPS obligatorio con Caddy delante. El servidor de Node solo escucha en 127.0.0.1 y lee las IP del proxy (`VC_PROXY=1`).
- Servicio con usuario propio y systemd endurecido: solo puede escribir en sus datos y en sus copias.
- Cortafuegos con solo SSH y web, y actualizaciones de seguridad del sistema automáticas.
- **Copias** diarias:
  - Cifradas con AES-256-GCM y una clave distinta de la del servidor, guardada también fuera (✓ prueba).
  - Se suben fuera del servidor. Restaurar nunca pisa los datos en uso, y una copia manipulada se rechaza (✓ prueba).
- Correo siempre cifrado (TLS o STARTTLS). No se pueden colar cabeceras (✓ prueba).
- Vigilancia externa de `/api/salud` y `/api/salud/copias`.
- `vc-admin comprobar` revisa la configuración antes de abrir (claves, direcciones https, correo, copias, doble factor).
- El registro de actividad, que guarda IP, se borra solo al año.

Queda por hacer cuando esté el servidor:

- Configurar SPF, DKIM y DMARC del dominio para que los correos no caigan en spam.
- Revisar de vez en cuando el registro y `npm audit`. Hoy solo avisa de dependencias de la compilación de la app (vite-plugin-pwa), no del servidor.
