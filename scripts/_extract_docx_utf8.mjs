import fs from 'node:fs'
import mammoth from 'mammoth'

const src = process.argv[2]
const out = process.argv[3]
if (!src || !out) {
  console.error('usage: node scripts/_extract_docx_utf8.mjs <docx> <out.txt>')
  process.exit(1)
}
const { value } = await mammoth.extractRawText({ path: src })
fs.writeFileSync(out, value, 'utf8')
console.log('wrote', out, 'chars', value.length)
