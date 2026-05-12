/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 高德地图 Web 端 Key（控制台应用名可设为 islandlocation） */
  readonly VITE_ISLANDLOCATION?: string
  /** 可选：直连后端，如 http://127.0.0.1:3001（与 API_PORT 一致），绕过 Vite /api 代理 */
  readonly VITE_API_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
