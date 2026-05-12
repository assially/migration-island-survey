import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = path.join(root, 'datas', 'longli', 'media', 'food')
const dstDir = path.join(root, 'public', 'longli-food')

const pairs = [
  ['E3饮食.jpg', 'e3-case-diet.jpg'],
  ['E3饮食-炒米.jpg', 'e3-chaomi.jpg'],
]

fs.mkdirSync(dstDir, { recursive: true })

for (const [from, to] of pairs) {
  const a = path.join(srcDir, from)
  const b = path.join(dstDir, to)
  if (!fs.existsSync(a)) {
    console.warn(`[copy-longli-food] 跳过（源不存在）: ${from}`)
    continue
  }
  fs.copyFileSync(a, b)
  console.log(`[copy-longli-food] ${from} → public/longli-food/${to}`)
}
