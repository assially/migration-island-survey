import http from 'node:http'
import https from 'node:https'
import { URL } from 'node:url'

/**
 * POST JSON（不依赖全局 fetch，兼容未内置 fetch 的 Node 版本）。
 * @param {string} urlStr
 * @param {Record<string, string>} headers
 * @param {unknown} jsonBody
 * @returns {Promise<{ ok: boolean, status: number, statusText: string, text: () => Promise<string>, json: () => Promise<unknown> }>}
 */
export function httpPostJson(urlStr, headers, jsonBody) {
  const body = JSON.stringify(jsonBody)
  const u = new URL(urlStr)
  const lib = u.protocol === 'https:' ? https : http
  const defaultPort = u.protocol === 'https:' ? 443 : 80

  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        hostname: u.hostname,
        port: u.port || defaultPort,
        path: `${u.pathname}${u.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body, 'utf8'),
          ...headers,
        },
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const buf = Buffer.concat(chunks)
          const status = res.statusCode ?? 0
          const statusText = res.statusMessage ?? ''
          const text = async () => buf.toString('utf8')
          const json = async () => {
            const s = buf.toString('utf8')
            return JSON.parse(s)
          }
          resolve({
            ok: status >= 200 && status < 300,
            status,
            statusText,
            text,
            json,
          })
        })
      },
    )
    req.on('error', reject)
    req.write(body, 'utf8')
    req.end()
  })
}
