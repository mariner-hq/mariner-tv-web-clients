import { request as http } from 'node:http'
import { request as https } from 'node:https'
import { URL } from 'node:url'

export function upstream(value) {
  if (!value) return
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value) {
    throw Error('MARINER_SERVER must be a fixed HTTP(S) origin without path or credentials')
  }
  return url
}

// Only the explicitly configured upstream receives credentials. Never proxy
// cookies or redirects, or let a browser choose the upstream in a request.
export function proxy(server, req, res) {
  if (req.headers['x-tv-upstream'] !== server.origin) return res.writeHead(403).end()
  if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) return res.writeHead(403).end()
  const request = server.protocol === 'https:' ? https : http
  const headers = {}
  for (const key of ['authorization', 'content-type', 'accept-language']) {
    if (req.headers[key]) headers[key] = req.headers[key]
  }
  const out = request(server, { method: req.method, path: req.url, headers }, response => {
    res.writeHead(response.statusCode, {
      'Content-Type': response.headers['content-type'] ?? 'application/octet-stream',
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    })
    response.pipe(res)
  })
  // Idle rooms can go 15 seconds between event-stream keep-alives.
  out.setTimeout(req.url.endsWith('/events') ? 45000 : 15000, () => out.destroy())
  res.on('close', () => out.destroy())
  out.on('error', () => res.headersSent ? res.destroy() : res.writeHead(502).end())
  req.pipe(out)
}
