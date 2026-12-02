import { CATEGORIAS } from './categorias.ts'
import type { Categoria, Evento, TipoEscena } from './tipos.ts'

/**
 * AGENDA DE LA DEMOSTRACIÓN: la programación de Navidad 2026/2027 de Valverde del Camino,
 * tal y como la publicó el Ayuntamiento en su cartel. Solo Valverde.
 *
 * - Los horarios son los del cartel, que avisa de que son aproximados. La hora de fin no
 *   viene en el cartel: es una estimación para que la app sepa cuándo ha terminado cada acto.
 * - El cartel no da precios: los actos en el teatro o con inscripción salen como
 *   «Precio por confirmar»; los de la calle, como gratis.
 * - Algunos lugares aún no tienen coordenadas exactas (sala de exposiciones, FEMU, restaurante):
 *   se ponen en el centro, junto a la plaza Ramón y Cajal. Se corrigen en el panel.
 *
 * Se usan en dos sitios: la versión de demostración (GitHub Pages, sin servidor) y
 * `npm run sembrar`, que los mete en la base de datos local para probar.
 */
type Sitio = { lugar: string; lat: number; lng: number }
const RAMON_Y_CAJAL: Sitio = { lugar: 'Plaza Ramón y Cajal', lat: 37.57296, lng: -6.754188 }
const TEATRO: Sitio = { lugar: 'Teatro Puerta del Andévalo', lat: 37.575099, lng: -6.750136 }
const PARROQUIA: Sitio = { lugar: 'Parroquia de Nuestra Señora del Reposo', lat: 37.572325, lng: -6.753607 }
const MERCADO: Sitio = { lugar: 'Mercado de Abastos', lat: 37.573842, lng: -6.753148 }
const enElCentro = (lugar: string): Sitio => ({ ...RAMON_Y_CAJAL, lugar })
const SALA = enElCentro('Sala de exposiciones «Pintor Domingo Delgado»')
const VALVERDE = { municipio: 'Valverde del Camino', zona: 'valverde' as const }

const AYUNTAMIENTO = 'Ayuntamiento de Valverde del Camino'
const PROGRAMA = 'Programación de Navidad 2026/2027 de Valverde del Camino. Todos los horarios son aproximados.'

interface Acto {
  id: string
  inicio: string
  fin: string
  titulo: string
  resumen: string
  donde: Sitio
  categoria: Categoria
  escena?: TipoEscena
  organizador?: string
  descripcion?: string
  publico?: string
  paraNinos?: boolean
  consultarPrecio?: boolean
}

function acto(a: Acto): Evento {
  return {
    id: a.id, titulo: a.titulo, resumen: a.resumen,
    descripcion: a.descripcion ? `${a.descripcion}\n\n${PROGRAMA}` : `${a.resumen}\n\n${PROGRAMA}`,
    inicio: a.inicio, fin: a.fin, ...a.donde, ...VALVERDE,
    organizador: a.organizador ?? AYUNTAMIENTO, precio: null, publico: a.publico ?? 'Todos los públicos',
    categoria: a.categoria, escena: a.escena ?? CATEGORIAS.find((c) => c.id === a.categoria)!.escena,
    ...(a.paraNinos ? { paraNinos: true } : {}),
    ...(a.consultarPrecio ? { consultarPrecio: true } : {}),
  }
}

/** Actuación en la plaza Ramón y Cajal, que es la mayoría del programa. */
const enLaPlaza = (id: string, inicio: string, fin: string, titulo: string, resumen: string, categoria: Categoria = 'musica') =>
  acto({ id, inicio, fin, titulo, resumen, donde: RAMON_Y_CAJAL, categoria })

export const EVENTOS: Evento[] = [
  // Viernes 27 de noviembre
  acto({ id: 'mercadillo-asociaciones', inicio: '2026-11-27T11:00', fin: '2026-11-27T14:30', titulo: 'Mercadillo de las Asociaciones',
    resumen: 'Las asociaciones del pueblo montan sus puestos en la plaza.', donde: RAMON_Y_CAJAL, categoria: 'mercados' }),
  acto({ id: 'todo-un-acierto', inicio: '2026-11-27T16:00', fin: '2026-11-27T19:00', titulo: 'Valverde del Camino. Todo un acierto',
    resumen: 'Campaña del Centro Comercial Abierto en los comercios del pueblo.', donde: enElCentro('Comercios del centro'),
    categoria: 'mercados', organizador: 'Centro Comercial Abierto Valverde del Camino' }),
  acto({ id: 'encendido-alumbrado', inicio: '2026-11-27T20:00', fin: '2026-11-27T21:30', titulo: 'Encendido del alumbrado navideño',
    resumen: 'Con espectáculo de nevada y personajes de dibujos animados.', organizador: 'ASVEA',
    descripcion: 'Encendido del alumbrado navideño a cargo de ASVEA, con espectáculo de nevada y personajes de dibujos animados. A continuación, música en directo.',
    donde: enElCentro('Centro de Valverde'), categoria: 'fiestas', paraNinos: true }),
  acto({ id: 'macarena-de-la-torre', inicio: '2026-11-27T21:30', fin: '2026-11-27T23:15', titulo: 'Macarena de la Torre',
    resumen: 'Música en directo tras el encendido del alumbrado.', donde: enElCentro('Centro de Valverde'), categoria: 'musica' }),
  acto({ id: 'dr-bellido', inicio: '2026-11-27T23:30', fin: '2026-11-28T01:00', titulo: 'Dr. Bellido',
    resumen: 'Música en directo en la noche del alumbrado.', donde: enElCentro('Centro de Valverde'), categoria: 'musica' }),
  acto({ id: 'dj-ribian-alumbrado', inicio: '2026-11-28T01:00', fin: '2026-11-28T03:00', titulo: 'DJ Ribian',
    resumen: 'Sesión de 01:00 a 03:00 para cerrar la noche del alumbrado.', donde: enElCentro('Centro de Valverde'), categoria: 'fiestas', publico: 'Jóvenes y adultos' }),

  // Del 4 al 8 de diciembre
  acto({ id: 'exposicion-manualidades', inicio: '2026-12-04T16:00', fin: '2026-12-08T18:00', titulo: 'Exposición Navideña de Manualidades',
    resumen: 'Del 4 al 8 de diciembre. Abre el día 4 a las 16:00.', donde: SALA, categoria: 'patrimonio',
    descripcion: 'Exposición Navideña de Manualidades. Apertura el día 4 a las 16:00; el resto de días, de 12:00 a 18:00.' }),

  // Viernes 11 de diciembre
  acto({ id: 'bailando-la-navidad', inicio: '2026-12-11T17:00', fin: '2026-12-11T18:30', titulo: '«Bailando la Navidad»',
    resumen: 'Actuación de la Escuela Municipal de Baile.', donde: RAMON_Y_CAJAL, categoria: 'fiestas', escena: 'musica',
    organizador: 'Escuela Municipal de Baile', paraNinos: true }),
  acto({ id: 'color-y-atmosfera', inicio: '2026-12-11T19:00', fin: '2026-12-11T20:30', titulo: '«Color y Atmósfera», de Juana Navarro',
    resumen: 'Inauguración de la exposición de la pintora valverdeña.', donde: SALA, categoria: 'patrimonio',
    descripcion: 'Inauguración de la exposición de la pintora valverdeña Juana Navarro. Se podrá visitar hasta el 3 de enero.' }),
  acto({ id: 'casa-de-bernarda-alba', inicio: '2026-12-11T20:00', fin: '2026-12-11T22:00', titulo: '«La Casa de Bernarda Alba»',
    resumen: 'Obra de teatro del Grupo de Teatro 27 Vueltas.', donde: TEATRO, categoria: 'teatro',
    organizador: 'Grupo de Teatro 27 Vueltas', consultarPrecio: true }),
  acto({ id: 'navi-fest', inicio: '2026-12-11T20:00', fin: '2026-12-12T02:00', titulo: '«NAVI-FEST»',
    resumen: 'Fiesta para la juventud con música en directo y barra sin alcohol.', donde: enElCentro('FEMU'),
    categoria: 'fiestas', publico: 'Jóvenes' }),

  // Del 14 de diciembre al 4 de enero
  acto({ id: 'ruta-de-belenes', inicio: '2026-12-14T10:00', fin: '2027-01-04T21:00', titulo: 'X Ruta de Belenes de Valverde del Camino',
    resumen: 'Del 14 de diciembre al 4 de enero, por los belenes del pueblo.', donde: enElCentro('Varios lugares del pueblo'),
    categoria: 'patrimonio', escena: 'iglesia', paraNinos: true }),

  // Miércoles 16 de diciembre
  acto({ id: 'concierto-conservatorio', inicio: '2026-12-16T18:00', fin: '2026-12-16T19:30', titulo: 'Concierto de Navidad del Conservatorio',
    resumen: 'El alumnado del Conservatorio de Música Antonio Garrido Gamonoso.', donde: TEATRO, categoria: 'musica',
    organizador: 'Conservatorio de Música Antonio Garrido Gamonoso', consultarPrecio: true }),

  // Viernes 18 de diciembre
  acto({ id: 'subasta-cabalgata', inicio: '2026-12-18T23:00', fin: '2026-12-19T01:00', titulo: 'Subasta de la Cabalgata de los Reyes Magos',
    resumen: 'La subasta tradicional de la Cabalgata.', donde: enElCentro('Restaurante Hacienda del Zapatero'),
    categoria: 'fiestas', publico: 'Adultos', consultarPrecio: true }),

  // Sábado 19 de diciembre
  acto({ id: 'conciertos-hosteleria', inicio: '2026-12-19T17:00', fin: '2026-12-19T23:00', titulo: 'Conciertos en la plaza',
    resumen: 'Desde las 17:00, organizados por la hostelería de la plaza Ramón y Cajal.', donde: RAMON_Y_CAJAL,
    categoria: 'musica', organizador: 'Hostelería de la Plaza Ramón y Cajal' }),

  // Domingo 20 de diciembre
  acto({ id: 'navidad-al-son-de-huelva', inicio: '2026-12-20T20:00', fin: '2026-12-20T22:00', titulo: '«Navidad al son de Huelva»',
    resumen: 'Flamenco navideño a beneficio de las Hermanas de la Cruz.', donde: TEATRO, categoria: 'musica', consultarPrecio: true }),

  // Miércoles 23 de diciembre
  acto({ id: 'concierto-banda-municipal', inicio: '2026-12-23T21:00', fin: '2026-12-23T22:30', titulo: 'Concierto de Navidad de la Banda Municipal',
    resumen: 'La Real Agrupación Artística y la Banda Municipal de Música.', donde: PARROQUIA, categoria: 'musica', escena: 'iglesia',
    organizador: 'Real Agrupación Artística y Banda Municipal de Música',
    descripcion: 'Concierto de Navidad de la Real Agrupación Artística y la Banda Municipal de Música, dirigido por don Antonio Garrido Pazos.' }),

  // Jueves 24 de diciembre
  acto({ id: 'pasacalles-tirachinos', inicio: '2026-12-24T13:00', fin: '2026-12-24T14:30', titulo: 'Pasacalles navideño',
    resumen: 'La Banda del Tirachinos sale desde la plaza Ramón y Cajal.', donde: RAMON_Y_CAJAL, categoria: 'fiestas',
    organizador: 'Banda del Tirachinos', paraNinos: true }),
  enLaPlaza('zambomba', '2026-12-24T17:00', '2026-12-24T18:45', 'Zambomba navideña', 'Villancicos y zambomba en la plaza.', 'fiestas'),
  enLaPlaza('los-fragels-pop', '2026-12-24T19:00', '2026-12-24T20:30', 'Los Fragels Pop', 'Concierto del grupo de música Los Fragels Pop.'),

  // Viernes 25 de diciembre
  enLaPlaza('kiko-pena', '2026-12-25T17:00', '2026-12-25T18:45', 'Kiko Peña', 'Concierto del artista flamenco Kiko Peña.'),
  enLaPlaza('la-cuarta-parte', '2026-12-25T19:00', '2026-12-25T20:45', 'La Cuarta Parte', 'Actuación del grupo La Cuarta Parte.'),
  enLaPlaza('lady-pink', '2026-12-25T21:00', '2026-12-25T23:15', 'Lady Pink', 'Actuación de Lady Pink.'),
  enLaPlaza('dj-javi-mejias', '2026-12-25T23:30', '2026-12-26T01:30', 'DJ Javi Mejías', 'Sesión de DJ Javi Mejías.', 'fiestas'),

  // Sábado 26 de diciembre
  acto({ id: 'carrera-de-navidad', inicio: '2026-12-26T11:00', fin: '2026-12-26T13:00', titulo: 'Carrera de Navidad',
    resumen: 'Salida desde la plaza Ramón y Cajal.', donde: RAMON_Y_CAJAL, categoria: 'deporte', consultarPrecio: true }),
  enLaPlaza('los-hombres-de-charlie', '2026-12-26T17:30', '2026-12-26T19:15', 'Los Hombres de Charlie', 'Concierto del grupo de música Los Hombres de Charlie.'),
  enLaPlaza('hijos-de-ruta', '2026-12-26T19:30', '2026-12-26T21:15', 'Hijos de Ruta', 'Actuación del grupo Hijos de Ruta.'),
  enLaPlaza('somos-nonina', '2026-12-26T21:30', '2026-12-26T23:15', 'Somos Nonina', 'Concierto del grupo Somos Nonina.'),
  enLaPlaza('dj-santi-gonzalez-26', '2026-12-26T23:30', '2026-12-27T01:30', 'DJ Santi González', 'Sesión de DJ Santi González.', 'fiestas'),

  // Jueves 31 de diciembre
  enLaPlaza('tenet', '2026-12-31T18:00', '2026-12-31T19:45', 'Tenet', 'Concierto del grupo de música Tenet.'),
  enLaPlaza('discovers', '2026-12-31T20:00', '2026-12-31T22:00', 'Discovers', 'Actuación de Discovers.'),
  acto({ id: 'campanadas', inicio: '2026-12-31T23:30', fin: '2027-01-01T00:30', titulo: 'Espectáculo especial de Campanadas',
    resumen: 'Para despedir el año y dar la bienvenida a 2027, al pie de la Torre.', donde: { ...PARROQUIA, lugar: 'Al pie de la Torre' },
    categoria: 'fiestas' }),

  // Viernes 1 de enero
  enLaPlaza('8-q-80', '2027-01-01T18:00', '2027-01-01T19:45', '8 Q 80', 'Actuación del grupo 8 Q 80.'),
  enLaPlaza('dj-cristian-tekila', '2027-01-01T20:00', '2027-01-01T22:45', 'DJ Cristian Tekila', 'Sesión de DJ Cristian Tekila.', 'fiestas'),
  enLaPlaza('dj-santi-gonzalez-1', '2027-01-01T23:00', '2027-01-02T01:00', 'DJ Santi González', 'Sesión de DJ Santi González.', 'fiestas'),

  // Sábado 2 de enero
  acto({ id: 'cantajuegos', inicio: '2027-01-02T16:00', fin: '2027-01-02T18:00', titulo: 'Cantajuegos y pintacaras',
    resumen: 'Canciones, juegos y caras pintadas para los peques.', donde: RAMON_Y_CAJAL, categoria: 'ninos', escena: 'fiesta', paraNinos: true }),
  enLaPlaza('v80', '2027-01-02T19:00', '2027-01-02T21:00', 'V80', 'Actuación del grupo valverdeño V80.'),
  enLaPlaza('dj-ribian-enero', '2027-01-02T21:15', '2027-01-02T22:45', 'DJ Ribian', 'Sesión de DJ Ribian.', 'fiestas'),
  enLaPlaza('alex-castro', '2027-01-02T23:00', '2027-01-03T00:45', 'Alex Castro', 'Concierto show del artista Alex Castro.'),

  // Domingo 3 de enero
  acto({ id: 'heraldo-real', inicio: '2027-01-03T16:00', fin: '2027-01-03T18:00', titulo: 'Llegada del Heraldo Real',
    resumen: 'El Heraldo Real de la Hermandad de Nuestra Señora del Reposo llega a la plaza.', donde: RAMON_Y_CAJAL,
    categoria: 'fiestas', organizador: 'Hermandad de Nuestra Señora del Reposo', paraNinos: true,
    descripcion: 'Llegada del Heraldo Real de la Hermandad de Nuestra Señora del Reposo a la plaza Ramón y Cajal.\n\nRecorrido: salida desde la plaza Ramón y Cajal, Valle de la Fuente, calle Menéndez y Pelayo, calle Benavente, calle Real de Arriba y llegada a la plaza Ramón y Cajal.' }),
  acto({ id: 'joana-jimenez', inicio: '2027-01-03T20:30', fin: '2027-01-03T22:30', titulo: 'Joana Jiménez',
    resumen: 'Actuación de la artista Joana Jiménez.', donde: TEATRO, categoria: 'musica', consultarPrecio: true }),

  // Martes 5 de enero
  acto({ id: 'cabalgata-de-reyes', inicio: '2027-01-05T17:00', fin: '2027-01-05T21:00', titulo: 'Cabalgata de Reyes Magos',
    resumen: 'Desde las 17:00 por las calles de Valverde.', donde: enElCentro('Recorrido por el pueblo'), categoria: 'fiestas', paraNinos: true,
    descripcion: 'Cabalgata de Reyes Magos, desde las 17:00.\n\nRecorrido: salida desde su sede en la carretera de Calañas, Real de Arriba, plaza Ramón y Cajal, Valle de la Fuente y vuelta por la carretera de Calañas.' }),

  // Todo diciembre
  acto({ id: 'cesta-mercado-de-abastos', inicio: '2026-12-01T09:00', fin: '2026-12-31T14:00', titulo: 'Sorteo de la cesta del Mercado de Abastos',
    resumen: 'Durante todo diciembre, sorteo de la cesta de los detallistas del mercado.', donde: MERCADO, categoria: 'mercados',
    organizador: 'Detallistas del Mercado de Abastos' }),
]

/**
 * Cuándo enseñar la agenda de ejemplo. La programación se ve en sus fechas reales; cuando ya ha
 * pasado entera, se mueve por semanas enteras para que la demostración siga teniendo planes.
 */
export function desfaseEjemplos(ahora = Date.now()) {
  const primero = Math.min(...EVENTOS.map((e) => Date.parse(`${e.inicio}:00Z`)))
  const ultimo = Math.max(...EVENTOS.map((e) => Date.parse(`${e.fin}:00Z`)))
  if (ultimo > ahora) return 0
  return Math.ceil((ahora + 86400_000 - primero) / (7 * 86400_000)) * 7 * 86400_000
}

/**
 * LUGARES E HISTORIAS DE EJEMPLO para la demostración y `npm run sembrar`.
 * Los lugares son reales (las paradas de la yincana); las historias son inventadas.
 */
export const LUGARES_EJEMPLO = [
  { slug: 'ermita-de-la-trinidad', nombre: 'Ermita de la Trinidad', direccion: 'Calle Trinidad, 50', lat: 37.572787, lng: -6.756766, anfitrion: 'Parroquia',
    descripcion: 'Pequeña ermita a la entrada del pueblo, lugar de paso de romerías y de promesas.' },
  { slug: 'parroquia-del-reposo', nombre: 'Parroquia de Nuestra Señora del Reposo', direccion: 'Calle Real de Arriba', lat: 37.572325, lng: -6.753607, anfitrion: 'Parroquia',
    descripcion: 'La iglesia mayor del pueblo. Sus campanas marcaron durante siglos las horas de trabajo y de descanso.' },
  { slug: 'mercado-municipal', nombre: 'Mercado Municipal', direccion: 'Calle Real de Arriba', lat: 37.573842, lng: -6.753148, anfitrion: 'Ayuntamiento',
    descripcion: 'Puestos de pescado, carne y verdura donde se ha hecho la compra de toda la vida.' },
  { slug: 'plaza-de-san-pedro', nombre: 'Plaza de San Pedro', direccion: 'Plaza de San Pedro', lat: 37.576271, lng: -6.754427, anfitrion: '',
    descripcion: 'Plaza de juegos de generaciones de chiquillos y de charlas a la fresca.' },
  { slug: 'casa-direccion', nombre: 'Casa Dirección', direccion: 'Carretera de Zalamea', lat: 37.580187, lng: -6.751342, anfitrion: 'Ayuntamiento',
    descripcion: 'Edificio de estilo inglés ligado a la época del ferrocarril minero.' },
]

export const HISTORIAS_EJEMPLO = [
  { lugar: 'ermita-de-la-trinidad', titulo: 'Los geranios de la abuela', epoca: '1960–1980', autor: 'Carmen (ejemplo)',
    texto: 'De chica, mi abuela me traía aquí cada domingo con un ramo de geranios de su patio. Decía que quien entraba con las manos vacías salía con la cabeza llena de cuentas pendientes.\n\nTodavía hoy, cuando paso por la puerta, me acuerdo del olor de aquellos geranios.' },
  { lugar: 'parroquia-del-reposo', titulo: 'La hora de las campanas', epoca: '1936–1960', autor: 'Antonio (ejemplo)',
    texto: 'Mi padre decía la hora por las campanas, porque el reloj de casa siempre iba mal. Cuando repicaban a mediodía, soltaba las herramientas y nos íbamos todos a comer.' },
  { lugar: 'mercado-municipal', titulo: 'El papelito de la compra', epoca: '1960–1980', autor: '',
    texto: 'Mi madre me mandaba a por el pescado los viernes con la cuenta apuntada en un papelito. Yo lo perdía siempre, así que la pescadera ya se sabía de memoria lo que comíamos en casa.' },
  { lugar: 'plaza-de-san-pedro', titulo: 'Farola encendida, a cenar', epoca: '1960–1980', autor: 'José María (ejemplo)',
    texto: 'Aquí jugábamos los chiquillos hasta que se encendían las farolas. Esa era la norma en todas las casas: farola encendida, a cenar. Y el que llegaba tarde, se quedaba sin postre.' },
  { lugar: 'casa-direccion', titulo: 'Cuatro palabras de inglés', epoca: '1936–1960', autor: 'Dolores (ejemplo)',
    texto: 'Mi abuelo trabajó con los ingleses y aprendió cuatro palabras de su idioma. Con esas cuatro se apañaba para todo, y en casa nos daba los buenos días en inglés, muy serio.' },
]
