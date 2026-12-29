import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import process from 'node:process'
import console from 'node:console'

const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.html': 'text/html', '.woff2': 'font/woff2' }
const port = Number(process.env.PORT ?? 7798)
const host = `127.0.0.1:${port}`

createServer(async (req, res) => {
  if (req.headers.host !== host) return res.writeHead(403).end()
  const path = req.url === '/' ? '/index.html' : req.url
  if (!/^\/(?:fonts\/)?[\w-]+\.\w+$/.test(path)) return res.writeHead(404).end()
  try {
    const bytes = await readFile(`dist/browser${path}`)
    res.writeHead(200, { 'Content-Type': types[extname(path)], 'Cache-Control': 'no-store' }).end(bytes)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, '127.0.0.1', () => { console.log(`Mariner TV: http://${host}/`) })
