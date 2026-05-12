/**
 * 开发时默认走相对路径 `/api`，经 Vite 代理到后端。
 * 若代理异常，可在 `.env` 设置 `VITE_API_BASE=http://127.0.0.1:3001`（与 API_PORT 一致）直连 Node API。
 */
export function apiUrl(path: string): string {
  const raw = import.meta.env.VITE_API_BASE as string | undefined
  const base = typeof raw === 'string' ? raw.trim().replace(/\/$/, '') : ''
  const p = path.startsWith('/') ? path : `/${path}`
  if (base) return `${base}${p}`
  return p
}
