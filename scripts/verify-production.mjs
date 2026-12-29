import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { request } from 'node:http'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const publishDirectory = resolve(process.argv[2] ?? '.local/production')
const env = { ...process.env }
for (const key of Object.keys(env)) {
  if (/^AiExtraction(?:__|:)/i.test(key)) delete env[key]
}
const server = spawn('dotnet', ['SubmitCheck.Api.dll', '--environment', 'Production', '--urls', 'http://127.0.0.1:0'], {
  cwd: publishDirectory, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
})
let log = ''
let startupError
for (const output of [server.stdout, server.stderr]) {
  output.on('data', chunk => { log = (log + chunk.toString()).slice(-8000) })
}
server.on('error', error => { startupError = error })

async function waitForAddress() {
  for (let attempt = 0; attempt < 150; attempt++) {
    if (startupError) throw startupError
    if (server.exitCode !== null) throw new Error('Published app exited before it could start.')
    const address = log.match(/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/)?.[1]
    if (address) return address
    await delay(100)
  }
  throw new Error('Published app did not start within 15 seconds.')
}

function fictionalPdf() {
  const content = 'BT /F1 14 Tf 40 720 Td (Include README.md.) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(content) + ' >>\nstream\n' + content + '\nendstream',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = []
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf))
    pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n'
  }
  const xref = Buffer.byteLength(pdf)
  pdf += 'xref\n0 6\n0000000000 65535 f \n'
  pdf += offsets.map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('')
  pdf += 'trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n' + xref + '\n%%EOF\n'
  return Buffer.from(pdf)
}

async function upload(origin, path, field, name, bytes) {
  const form = new FormData()
  form.append(field, new Blob([bytes]), name)
  const response = await fetch(origin + path, { method: 'POST', body: form, signal: AbortSignal.timeout(20_000) })
  assert.equal(response.headers.get('cache-control'), 'no-store', path)
  return { status: response.status, body: await response.json() }
}

function hold(origin, path, field, name) {
  const boundary = 'SubmitCheckPublishedSample'
  const connection = request(origin + path, {
    method: 'POST', headers: { 'Content-Type': 'multipart/form-data; boundary=' + boundary },
  })
  connection.on('error', () => {})
  connection.write('--' + boundary + '\r\nContent-Disposition: form-data; name="' + field + '"; filename="' + name +
    '"\r\nContent-Type: application/octet-stream\r\n\r\nFictional interrupted upload')
  return connection
}

const connections = []
try {
  const origin = await waitForAddress()
  const get = path => fetch(origin + path, { signal: AbortSignal.timeout(10_000) })
  const root = await get('/')
  assert.equal(root.status, 200)
  assert.match(root.headers.get('content-type'), /^text\/html\b/)
  assert.equal(root.headers.get('cache-control'), 'no-cache')
  assert.equal(root.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(root.headers.get('referrer-policy'), 'no-referrer')
  const html = await root.text()
  const js = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
  const css = html.match(/href="(\/assets\/[^"]+\.css)"/)?.[1]
  assert.ok(js && css, 'Index points to the built JavaScript and CSS.')
  for (const [path, type] of [[js, /javascript/], [css, /text\/css/], ['/submitcheck.svg', /image\/svg\+xml/]]) {
    const asset = await get(path)
    assert.equal(asset.status, 200)
    assert.match(asset.headers.get('content-type'), type)
    assert.ok((await asset.arrayBuffer()).byteLength > 0)
    if (path.startsWith('/assets/')) assert.match(asset.headers.get('cache-control'), /immutable/)
  }
  for (const path of ['/api/unknown', '/assets/missing.js', '/@vite/client', '/src/main.tsx',
    '/appsettings.json', '/appsettings.Production.json', '/appsettings.Development.json', '/SubmitCheck.Api.dll']) {
    assert.equal((await get(path)).status, 404, path)
  }
  const badHost = request(origin, { headers: { Host: 'example.invalid' } })
  badHost.setTimeout(5000, () => badHost.destroy(new Error('Host filter check timed out.')))
  badHost.end()
  const [hostRejection] = await once(badHost, 'response')
  hostRejection.resume()
  assert.equal(hostRejection.statusCode, 400)
  assert.deepEqual(await (await get('/api/health')).json(), { status: 'ok' })
  const ai = await get('/api/documents/ai/status')
  assert.equal(ai.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await ai.json(), { available: false })
  assert.equal((await fetch(origin + '/api/documents/ai/extract', { method: 'POST' })).status, 503)

  const zipPath = '/api/archives/inspect'
  const pdfPath = '/api/documents/extract'
  const zip = Buffer.alloc(22)
  zip.writeUInt32LE(0x06054b50)
  const pdf = fictionalPdf()
  const inspect = bytes => upload(origin, zipPath, 'archive', 'fictional.zip', bytes ?? zip)
  const extract = bytes => upload(origin, pdfPath, 'document', 'fictional.pdf', bytes ?? pdf)
  assert.equal((await inspect()).body.fileCount, 0)
  const document = await extract()
  assert.equal(document.status, 200, JSON.stringify(document.body))
  assert.equal(document.body.pages[0].text, 'Include README.md.')
  const badZip = await inspect(Buffer.from('Fictional malformed archive'))
  const badPdf = await extract(Buffer.from('%PDF-1.4\nFictional incomplete PDF'))
  assert.deepEqual([badZip.status, badZip.body.code], [400, 'invalid_zip'])
  assert.deepEqual([badPdf.status, badPdf.body.code], [422, 'invalid_pdf'])
  assert.deepEqual(await (await get('/api/archives/limits')).json(), { maxArchiveBytes: 20 * 1024 * 1024 })
  assert.deepEqual(await (await get('/api/documents/limits')).json(), { maxPdfBytes: 10 * 1024 * 1024 })

  connections.push(hold(origin, zipPath, 'archive', 'one.zip'), hold(origin, zipPath, 'archive', 'two.zip'),
    hold(origin, pdfPath, 'document', 'one.pdf'))
  await delay(300)
  const [zipBusy, pdfBusy] = await Promise.all([inspect(), extract()])
  assert.deepEqual([zipBusy.status, zipBusy.body.code], [503, 'inspection_busy'])
  assert.deepEqual([pdfBusy.status, pdfBusy.body.code], [503, 'extraction_busy'])
  for (const connection of connections) connection.destroy()
  let recovered
  for (let attempt = 0; attempt < 20; attempt++) {
    recovered = await Promise.all([inspect(), extract()])
    if (recovered.every(result => result.status === 200)) break
    await delay(50)
  }
  assert.ok(recovered.every(result => result.status === 200), 'Upload slots are available after cancellation.')
  console.log('Published app passed static files, routing, host filtering, default AI, PDF worker, ZIP and upload admission checks.')
} catch (error) {
  console.error(log)
  throw error
} finally {
  for (const connection of connections) connection.destroy()
  if (server.exitCode === null && server.pid) {
    const exited = once(server, 'exit')
    server.kill()
    await exited
  }
}
