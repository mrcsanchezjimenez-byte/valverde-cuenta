# Cookies y almacenamiento en el navegador

> Borrador para revisar.

Valverde Cuenta **no usa cookies de seguimiento, ni de publicidad, ni de analítica**. Por eso no hay banner de cookies: solo se usa lo imprescindible para que funcione.

## En la app y la web pública

No hay cookies. El navegador guarda en tu dispositivo (almacenamiento local), y nunca se manda a nadie:

| Qué | Para qué |
|---|---|
| Tus planes guardados, a quién sigues, tu avance en la yincana y las placas descubiertas | Que la app lo recuerde |
| El código de tus inscripciones | Poder consultarlas o cancelarlas |
| Qué avisos quieres y el identificador secreto de tu suscripción | Cambiar tus avisos o darte de baja |
| Una copia de la agenda | Que la app abra al instante y funcione sin cobertura |

Se borra todo borrando los datos del sitio en el navegador o desinstalando la app.

## En el panel de gestión

Solo una cookie **técnica de sesión** (`__Host-vc_sesion`), necesaria para entrar con tu cuenta:

- Es `HttpOnly`, `Secure` y `SameSite=Strict`.
- Caduca al cerrar sesión o tras el tiempo máximo de cada tipo de cuenta.

Al ser estrictamente necesaria, no requiere consentimiento (art. 22.2 LSSI).

## Mapas

Las teselas del mapa se piden a [PROVEEDOR DE MAPAS] sin cookies. Ese proveedor recibe la IP, como cualquier servidor web al que se pide una imagen.
