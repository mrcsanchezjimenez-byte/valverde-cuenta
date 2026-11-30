# Registro de actividades de tratamiento (art. 30 RGPD)

> Documento interno. No se publica. Borrador para revisar. Responsable: [TITULAR], [NIF], [CORREO DE PRIVACIDAD].

Medidas de seguridad comunes a todos los tratamientos (detalle en [docs/seguridad.md](../seguridad.md)):

- HTTPS en todo.
- Contraseñas con scrypt y doble factor obligatorio para dirección.
- Sesiones seguras y límites de intentos.
- Registro de actividad.
- Servidor endurecido y alojado en la UE.
- Copias cifradas (AES-256-GCM) con clave aparte, también guardadas fuera del servidor.
- Borrado automático al acabar cada plazo.

| # | Tratamiento | Personas | Datos | Finalidad | Base legal | Destinatarios | Plazo | Borrado |
|---|---|---|---|---|---|---|---|---|
| 1 | Cuentas de entidades | Representantes de asociaciones e instituciones | Nombre de la entidad y CIF, persona de contacto, teléfono, correo, web, contraseña (hash), doble factor (cifrado) | Verificar la entidad y dejarle publicar | 6.1.b | Alojamiento | Mientras tenga cuenta | A mano al darse de baja |
| 2 | Cuentas de comercios y facturación | Titulares y contactos de comercios | Nombre del negocio y NIF o CIF, persona de contacto, teléfono, correo, planes, importes y números de factura | Guía de comercios, planes y cobros | 6.1.b y 6.1.c | Alojamiento, gestoría | Cuenta: mientras exista. Facturación: 6 años | A mano |
| 3 | Inscripciones a actividades (**encargado** por cuenta de la entidad organizadora) | Personas que se inscriben | Nombre, teléfono o correo, número de personas, código de inscripción (huella) | Gestionar las plazas | 6.1.b (la decide la entidad) | La entidad organizadora; alojamiento | Un mes tras la actividad | Automático |
| 4 | Historias del pueblo | Quien envía y personas que aparecen | Texto, fotos, audio, firma, datos de contacto, consentimientos con fecha y versión | Publicar la memoria del pueblo | 6.1.a | Alojamiento | Mientras esté publicada; contacto hasta que se pida borrar | A mano («Borrar para siempre», con los archivos) |
| 5 | Avisos al móvil | Usuarios de la app que los activan | Dirección de avisos del dispositivo, preferencias, nombres de organizadores seguidos e identificadores de eventos guardados | Mandar los avisos elegidos | 6.1.a | Servicios de avisos de Google, Apple o Mozilla (solo el texto cifrado del aviso); alojamiento | Hasta la baja; 13 meses sin abrir la app | Automático |
| 6 | Cuentas de dirección | Pilar, Marcos y quien designen | Nombre, correo, contraseña (hash), doble factor | Moderar y gestionar | 6.1.b | Alojamiento | Mientras dure la relación | A mano |
| 7 | Registro de actividad y seguridad | Cualquiera que use el panel o la API | Acción, fecha, cuenta, IP | Seguridad y detectar abusos | 6.1.f | Alojamiento | Un año | Automático |
| 8 | Correos del servicio | Entidades, comercios, inscritos, dirección | Correo y contenido del aviso | Confirmar cuentas, avisar de publicaciones e inscripciones | 6.1.b | Proveedor de correo | Lo que marque el proveedor | — |
| 9 | Copias de seguridad | Todas las anteriores | Todo lo anterior, cifrado | Poder recuperar el servicio | 6.1.f y art. 32 | Almacenamiento de copias (UE) | 14 diarias más una mensual durante un año | Automático |

No se tratan datos de categorías especiales a propósito. Una historia podría mencionar religión o salud; si es así, se publica solo con el consentimiento expreso de quien la cuenta, o se corrige.

No se hacen perfiles ni decisiones automatizadas. Fuera de la UE solo se transfiere lo indicado en el punto 5 (Marco de Privacidad de Datos UE-EE. UU.).
