/**
 * Copias de seguridad: la base de datos y todos los archivos (fotos, audios, imágenes) en un solo
 * fichero, comprimido y cifrado con AES-256-GCM.
 *
 * - La clave (VC_CLAVE_COPIAS) es distinta de la del servidor: hay que guardarla también fuera
 *   (en un gestor de contraseñas de Pilar y de Marcos). Sin ella, las copias no se pueden abrir.
 * - El cifrado detecta cualquier cambio en el fichero: una copia manipulada o rota no se restaura.
 * - Restaurar nunca pisa los datos en uso: siempre va a una carpeta nueva.
 *
 * Formato: «VCCOPIA1» + 12 bytes de iv + datos cifrados + 16 bytes de etiqueta. Dentro (gzip),
 * cada archivo va como [largo del nombre u16][nombre][tamaño u64][bytes], y un nombre vacío al final.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import {
  appendFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readSync,
  closeSync, renameSync, rmSync, statSync, unlinkSync, writeSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Readable, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'
import { ahoraLocal } from './bd.ts'

const MAGIA = Buffer.from('VCCOPIA1')
const CABECERA = MAGIA.length + 12
const ETIQUETA = 16

export interface Opciones {
  /** Carpeta de datos del servidor (base de datos y archivos). */
  datos: string
  /** Carpeta donde se guardan las copias. */
  copias: string
  /** Clave de 32 bytes. */
  clave: Buffer
}

function comprobarClave(clave: Buffer) {
  if (clave.length !== 32) throw new Error('La clave de las copias (VC_CLAVE_COPIAS) debe tener 32 bytes en base64.')
}

/** Todos los archivos subidos, con su ruta relativa (siempre con «/»). */
function archivosDe(datos: string) {
  const raiz = join(datos, 'archivos')
  const lista: string[] = []
  const recorrer = (c: string) => {
    if (!existsSync(c)) return
    for (const e of readdirSync(c, { withFileTypes: true })) {
      const ruta = join(c, e.name)
      if (e.isDirectory()) recorrer(ruta)
      else if (e.isFile()) lista.push(ruta)
    }
  }
  recorrer(raiz)
  return lista.map((r) => ({ ruta: r, nombre: relative(datos, r).split(sep).join('/') }))
}

async function* entradas(ficheros: { ruta: string; nombre: string }[]) {
  for (const f of ficheros) {
    const nombre = Buffer.from(f.nombre)
    const cab = Buffer.alloc(2 + nombre.length + 8)
    cab.writeUInt16BE(nombre.length, 0)
    nombre.copy(cab, 2)
    cab.writeBigUInt64BE(BigInt(statSync(f.ruta).size), 2 + nombre.length)
    yield cab
    for await (const trozo of createReadStream(f.ruta)) yield trozo as Buffer
  }
  yield Buffer.from([0, 0])
}

/** Hace una copia ahora. Devuelve la ruta del fichero. */
export async function hacerCopia(o: Opciones, ahora = new Date()) {
  comprobarClave(o.clave)
  mkdirSync(o.copias, { recursive: true })
  const temporal = mkdtempSync(join(tmpdir(), 'vc-copia-'))
  try {
    // VACUUM INTO saca una foto coherente de la base de datos aunque el servidor esté funcionando.
    const db = join(temporal, 'valverde.db')
    const origen = new DatabaseSync(join(o.datos, 'valverde.db'), { readOnly: true })
    try {
      origen.prepare('VACUUM INTO ?').run(db)
    } finally {
      origen.close()
    }
    const nombre = `valverde-${ahoraLocal(ahora).replace(/[:T]/g, '-')}-${randomBytes(3).toString('hex')}.vccopia`
    const destino = join(o.copias, nombre)
    const parcial = `${destino}.parcial`
    const iv = randomBytes(12)
    const cifrador = createCipheriv('aes-256-gcm', o.clave, iv)
    const salida = createWriteStream(parcial)
    salida.write(Buffer.concat([MAGIA, iv]))
    await pipeline(Readable.from(entradas([{ ruta: db, nombre: 'valverde.db' }, ...archivosDe(o.datos)])), createGzip({ level: 6 }), cifrador, salida)
    appendFileSync(parcial, cifrador.getAuthTag())
    renameSync(parcial, destino)
    return destino
  } finally {
    rmSync(temporal, { recursive: true, force: true })
  }
}

/** Lee las entradas del flujo descomprimido y las escribe en la carpeta de destino. */
function escritorDeEntradas(destino: string) {
  let pendiente: Buffer = Buffer.alloc(0)
  let actual: { fd: number; quedan: bigint } | null = null
  let terminado = false
  let ficheros = 0
  const procesar = () => {
    for (;;) {
      if (terminado) return
      if (actual) {
        if (!pendiente.length) return
        const n = Number(actual.quedan < BigInt(pendiente.length) ? actual.quedan : BigInt(pendiente.length))
        if (n) {
          const trozo = pendiente.subarray(0, n)
          let escrito = 0
          while (escrito < trozo.length) escrito += writeSync(actual.fd, trozo.subarray(escrito))
        }
        pendiente = pendiente.subarray(n)
        actual.quedan -= BigInt(n)
        if (actual.quedan === 0n) {
          closeSync(actual.fd)
          actual = null
        }
        continue
      }
      if (pendiente.length < 2) return
      const largo = pendiente.readUInt16BE(0)
      if (largo === 0) {
        terminado = true
        return
      }
      if (pendiente.length < 2 + largo + 8) return
      const nombre = pendiente.subarray(2, 2 + largo).toString()
      const tam = pendiente.readBigUInt64BE(2 + largo)
      pendiente = pendiente.subarray(2 + largo + 8)
      // Nada de rutas que se salgan de la carpeta de destino.
      if (nombre.includes('..') || nombre.startsWith('/') || nombre.includes('\\') || !/^(valverde\.db|archivos\/[\w./-]+)$/.test(nombre)) {
        throw new Error(`Nombre no válido dentro de la copia: ${nombre}`)
      }
      const ruta = join(destino, ...nombre.split('/'))
      mkdirSync(dirname(ruta), { recursive: true })
      actual = { fd: openSync(ruta, 'wx'), quedan: tam }
      ficheros++
      if (tam === 0n) {
        closeSync(actual.fd)
        actual = null
      }
    }
  }
  const w = new Writable({
    write(trozo: Buffer, _, listo) {
      try {
        pendiente = pendiente.length ? Buffer.concat([pendiente, trozo]) : trozo
        procesar()
        listo()
      } catch (e) {
        listo(e as Error)
      }
    },
    final(listo) {
      if (actual) closeSync(actual.fd)
      listo(terminado ? null : new Error('La copia está incompleta.'))
    },
  })
  return { w, ficheros: () => ficheros }
}

/**
 * Descifra una copia en una carpeta nueva (que no debe existir). Si la copia está manipulada, rota
 * o la clave no es la buena, no deja nada a medias.
 */
export async function restaurarCopia(fichero: string, destino: string, clave: Buffer) {
  comprobarClave(clave)
  if (existsSync(destino)) throw new Error(`La carpeta ${destino} ya existe: restaura siempre en una carpeta nueva.`)
  const tam = statSync(fichero).size
  if (tam < CABECERA + ETIQUETA) throw new Error('Esto no es una copia de Valverde Cuenta.')
  const fd = openSync(fichero, 'r')
  const cab = Buffer.alloc(CABECERA)
  const etiqueta = Buffer.alloc(ETIQUETA)
  try {
    readSync(fd, cab, 0, CABECERA, 0)
    readSync(fd, etiqueta, 0, ETIQUETA, tam - ETIQUETA)
  } finally {
    closeSync(fd)
  }
  if (!cab.subarray(0, MAGIA.length).equals(MAGIA)) throw new Error('Esto no es una copia de Valverde Cuenta.')
  const descifrador = createDecipheriv('aes-256-gcm', clave, cab.subarray(MAGIA.length))
  descifrador.setAuthTag(etiqueta)
  const parcial = `${destino}.parcial-${randomBytes(3).toString('hex')}`
  mkdirSync(parcial, { recursive: true })
  const escritor = escritorDeEntradas(parcial)
  try {
    await pipeline(createReadStream(fichero, { start: CABECERA, end: tam - ETIQUETA - 1 }), descifrador, createGunzip(), escritor.w)
    renameSync(parcial, destino)
    return { ficheros: escritor.ficheros() }
  } catch (e) {
    rmSync(parcial, { recursive: true, force: true })
    const m = (e as Error).message
    // Con otra clave o un byte cambiado, falla el descifrado o la descompresión: el mensaje es el mismo.
    throw new Error(/Nombre no válido|incompleta/.test(m) ? m : 'La copia está dañada o la clave no es la buena.')
  }
}

/**
 * Comprueba una copia de verdad: la descifra en una carpeta temporal, revisa la base de datos y
 * cuenta lo que hay. Es «probar a restaurar» sin tocar nada.
 */
export async function comprobarCopia(fichero: string, clave: Buffer) {
  const temporal = join(mkdtempSync(join(tmpdir(), 'vc-comprobar-')), 'datos')
  try {
    const { ficheros } = await restaurarCopia(fichero, temporal, clave)
    const db = new DatabaseSync(join(temporal, 'valverde.db'), { readOnly: true })
    try {
      const integridad = (db.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check
      const cuenta = (t: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n
      return {
        integridad, ficheros,
        version: (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version,
        eventos: cuenta('eventos'), entidades: cuenta('entidades'), historias: cuenta('historias'), comercios: cuenta('comercios'),
      }
    } finally {
      db.close()
    }
  } finally {
    rmSync(dirname(temporal), { recursive: true, force: true })
  }
}

export const listarCopias = (copias: string) =>
  existsSync(copias) ? readdirSync(copias).filter((f) => f.endsWith('.vccopia')).sort() : []

/** Se quedan las 14 últimas y, de antes, una por mes durante un año. */
export function podarCopias(copias: string) {
  const todas = listarCopias(copias).reverse()
  const quedan = new Set(todas.slice(0, 14))
  const meses = new Set<string>()
  for (const f of todas) {
    const mes = f.slice('valverde-'.length, 'valverde-'.length + 7)
    if (!meses.has(mes) && meses.size < 12) {
      meses.add(mes)
      quedan.add(f)
    }
  }
  for (const f of todas) if (!quedan.has(f)) unlinkSync(join(copias, f))
  for (const f of readdirSync(copias)) if (f.endsWith('.parcial')) unlinkSync(join(copias, f))
}

/** ¿Hay ya copia de hoy? (por el nombre, en hora de Valverde) */
export const hayCopiaDe = (copias: string, dia: string) => listarCopias(copias).some((f) => f.startsWith(`valverde-${dia}`))
