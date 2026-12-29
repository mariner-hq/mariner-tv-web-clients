import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import process from 'node:process'
import console from 'node:console'
import { proxy, upstream } from './proxy.mjs'

const types = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.html': 'text/html', '.woff2': 'font/woff2' }
const port = Number(process.env.PORT ?? 7798)
const host = `127.0.0.1:${port}`
const server = upstream(process.env.MARINER_SERVER)

createServer(async (req, res) => {
  if (req.headers.host !== host) return res.writeHead(403).end()
  if (server && req.url.startsWith('/api/v1/')) return proxy(server, req, res)
  const path = req.url === '/' ? '/index.html' : req.url
  if (!/^\/(?:fonts\/)?[\w-]+\.\w+$/.test(path)) return res.writeHead(404).end()
  try {
    let bytes = await readFile(`dist/browser${path}`)
    if (server && path === '/index.html') {
      bytes = bytes.toString().replace('</head>', `<meta name="server" content="${server.origin}"></head>`)
    }
    res.writeHead(200, { 'Content-Type': types[extname(path)], 'Cache-Control': 'no-store' }).end(bytes)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, '127.0.0.1', () => { console.log(`Mariner TV: http://${host}/`) })
