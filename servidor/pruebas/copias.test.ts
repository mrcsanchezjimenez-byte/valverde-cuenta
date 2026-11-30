import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { ejecutar, uno } from './ayudas.ts'

const { iniciarBd } = await import('../bd.ts')
const { comprobarCopia, hacerCopia, podarCopias, restaurarCopia } = await import('../copias.ts')
const { componerMensaje, enviarSmtp } = await import('../smtp.ts')

function datosDePrueba() {
  const raiz = mkdtempSync(join(tmpdir(), 'vc-copias-'))
  const datos = join(raiz, 'datos')
  mkdirSync(join(datos, 'archivos', 'ab'), { recursive: true })
  iniciarBd(join(datos, 'valverde.db'))
  ejecutar("INSERT INTO entidades (nombre, tipo, cif, municipio_id, estado) VALUES ('Peña de prueba', 'pena', 'G00000000', 1, 'verificada')")
  const foto = randomBytes(200_000)
  writeFileSync(join(datos, 'archivos', 'ab', 'foto.jpg'), foto)
  writeFileSync(join(datos, 'archivos', 'vacio.txt'), '')
  return { raiz, datos, copias: join(raiz, 'copias'), foto }
}

test('una copia cifrada se restaura entera: base de datos y archivos', async () => {
  const d = datosDePrueba()
  const clave = randomBytes(32)
  const f = await hacerCopia({ datos: d.datos, copias: d.copias, clave })
  assert.ok(f.endsWith('.vccopia'))
  // No se ve nada en claro dentro del fichero.
  assert.ok(!readFileSync(f).includes(Buffer.from('Peña de prueba')))

  const destino = join(d.raiz, 'restaurada')
  const r = await restaurarCopia(f, destino, clave)
  assert.equal(r.ficheros, 3)
  assert.deepEqual(readFileSync(join(destino, 'archivos', 'ab', 'foto.jpg')), d.foto)
  const db = new DatabaseSync(join(destino, 'valverde.db'), { readOnly: true })
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM entidades WHERE nombre = 'Peña de prueba'").get() as { n: number }).n, 1)
  db.close()

  const c = await comprobarCopia(f, clave)
  assert.equal(c.integridad, 'ok')
  assert.ok(c.version >= 7)
  await assert.rejects(restaurarCopia(f, destino, clave), /ya existe/, 'nunca pisa una carpeta')
})

test('una copia manipulada o con otra clave no se restaura ni deja restos', async () => {
  const d = datosDePrueba()
  const clave = randomBytes(32)
  const f = await hacerCopia({ datos: d.datos, copias: d.copias, clave })
  const destino = join(d.raiz, 'mala')
  await assert.rejects(restaurarCopia(f, destino, randomBytes(32)), /dañada o la clave/)
  assert.equal(existsSync(destino), false)

  const bytes = readFileSync(f)
  bytes[bytes.length - 100] ^= 1
  writeFileSync(f, bytes)
  await assert.rejects(restaurarCopia(f, destino, clave))
  assert.equal(existsSync(destino), false)
  assert.equal(readdirSync(d.raiz).filter((x) => x.startsWith('mala')).length, 0)
})

test('se guardan las 14 últimas copias y una por mes de antes', () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'vc-podar-'))
  for (let i = 0; i < 90; i++) {
    const d = new Date(Date.UTC(2026, 8, 1) + i * 86400_000).toISOString().slice(0, 10)
    writeFileSync(join(carpeta, `valverde-${d}-03-00-abcdef.vccopia`), 'x')
  }
  podarCopias(carpeta)
  const quedan = readdirSync(carpeta)
  assert.equal(quedan.length, 14 + 2, '14 recientes + septiembre y octubre')
  assert.ok(quedan.includes('valverde-2026-09-30-03-00-abcdef.vccopia'))
})

test('el correo sale por SMTP con autenticación y el texto bien codificado', async () => {
  const recibido: string[] = []
  const servidor = createServer((s) => {
    s.setEncoding('utf8')
    s.write('220 prueba ESMTP\r\n')
    let datos = false
    let buf = ''
    s.on('data', (d: string) => {
      buf += d
      let i
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const linea = buf.slice(0, i)
        buf = buf.slice(i + 2)
        recibido.push(linea)
        if (datos) {
          if (linea === '.') {
            datos = false
            s.write('250 en cola\r\n')
          }
          continue
        }
        if (linea.startsWith('EHLO')) s.write('250-prueba\r\n250 AUTH PLAIN\r\n')
        else if (linea.startsWith('AUTH PLAIN')) s.write(linea.endsWith(Buffer.from('\0avisos\0secreta').toString('base64')) ? '235 bien\r\n' : '535 no\r\n')
        else if (linea.startsWith('MAIL') || linea.startsWith('RCPT')) s.write('250 vale\r\n')
        else if (linea === 'DATA') {
          datos = true
          s.write('354 adelante\r\n')
        } else if (linea === 'QUIT') s.end('221 adiós\r\n')
      }
    })
  })
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok))
  const puerto = (servidor.address() as { port: number }).port
  await enviarSmtp({ host: '127.0.0.1', puerto, usuario: 'avisos', clave: 'secreta', de: 'Valverde Cuenta <avisos@ejemplo.es>', seguridad: 'ninguna' },
    'pilar@ejemplo.es', 'Evento publicado · Valverde Cuenta', 'Hola,\n.\nUna línea con punto y tildes: ñandú.')
  servidor.close()
  assert.ok(recibido.includes('MAIL FROM:<avisos@ejemplo.es>'))
  assert.ok(recibido.includes('RCPT TO:<pilar@ejemplo.es>'))
  const asunto = recibido.find((l) => l.startsWith('Subject: '))!
  assert.equal(Buffer.from(asunto.match(/=\?UTF-8\?B\?(.+)\?=/)![1], 'base64').toString(), 'Evento publicado · Valverde Cuenta')
  const cuerpo = recibido.slice(recibido.indexOf('') + 1, recibido.indexOf('.')).join('')
  assert.equal(Buffer.from(cuerpo, 'base64').toString(), 'Hola,\r\n.\r\nUna línea con punto y tildes: ñandú.')
  void uno
})

test('no se pueden colar cabeceras en el correo', async () => {
  await assert.rejects(enviarSmtp({ host: '127.0.0.1', puerto: 1, usuario: 'a', clave: 'b', de: 'a@b.es', seguridad: 'ninguna' }, 'x@y.es\r\nBcc: z@w.es', 'Hola', 'x'))
  assert.match(componerMensaje('a@b.es', 'c@d.es', 'Hola', 'x'), /^From: a@b\.es\r\nTo: c@d\.es\r\nSubject: Hola\r\n/)
})
