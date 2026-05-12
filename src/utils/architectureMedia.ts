/**
 * 建筑子模块附件：`/datas` 由后端 express.static 提供（开发时 Vite 代理到 API 端口）。
 * 路径逐段 URL 编码以支持中文文件名。
 */

export type ArchMediaItem =
  | { kind: 'image'; title: string; path: string }
  | { kind: 'video'; title: string; path: string }
  | { kind: 'pdf'; title: string; path: string }
  | { kind: 'doc'; title: string; path: string }
  | { kind: 'link'; title: string; href: string }

export function datasAssetUrl(relativePath: string): string {
  const clean = relativePath
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
  return '/datas/' + clean.map((s) => encodeURIComponent(s)).join('/')
}

/**
 * 当前库内个案名 → 多媒体条目。
 * 隆里建筑图等可置于 `datas/longli/media/building/` 后自动可访问；
 * 链接类可在此追加 `{ kind: 'link', title, href }`。
 */
export const ARCHITECTURE_MEDIA_BY_CASE: Record<string, ArchMediaItem[]> = {
  屯堡人: [
    {
      kind: 'pdf',
      title: '黔中屯堡空间形态与传统营造技艺研究（袁瑞）',
      path: 'tunbao/papers/building/90.黔中屯堡空间形态与传统营造技艺研究_袁瑞.pdf',
    },
    {
      kind: 'pdf',
      title: '明王朝遗民部落 古屯堡游历记',
      path: 'tunbao/research/7.明王朝遗民部落 古屯堡游历记 (青禾著) (Z-Library).pdf',
    },
    {
      kind: 'pdf',
      title: '晚清至民国贵州安顺吉昌屯堡契约文书研究（杜成材）',
      path: 'tunbao/papers/4.9 卫所、制度、契约/119.晚清至民国贵州安顺吉昌屯堡契约文书研究_杜成材.pdf',
    },
    {
      kind: 'pdf',
      title: '明代贵州省军政建制演变与地方治理研究（夏自金）',
      path: 'tunbao/papers/4.9 卫所、制度、契约/47.明代贵州省军政建制演变与地方治理研究_夏自金.pdf',
    },
  ],
  隆里汉族移民: [
    {
      kind: 'image',
      title: '建筑·安定门（请将素材置于 datas/longli/media/building/）',
      path: 'longli/media/building/F3建筑-安定门.jpg',
    },
  ],
}

export function getArchitectureMedia(caseName: string): ArchMediaItem[] {
  return ARCHITECTURE_MEDIA_BY_CASE[caseName] ?? []
}

export function casesWithArchitectureMedia(): string[] {
  return Object.keys(ARCHITECTURE_MEDIA_BY_CASE)
}
