/** 浏览器内从 Word（.docx）/ PDF 抽取纯文本，不依赖后端接口（.doc 旧格式请另存为 .docx） */

let pdfWorkerInited = false

export async function extractTextFromUploadBinary(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.doc')) {
    throw new Error(
      '暂不支持 .doc 旧格式，请在 Word 中使用「另存为」保存为 .docx 后再上传。',
    )
  }
  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth')
    const r = await mammoth.default.extractRawText({ arrayBuffer: await file.arrayBuffer() })
    return String(r.value ?? '').trim()
  }
  if (name.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist')
    if (!pdfWorkerInited) {
      const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
      pdfjs.GlobalWorkerOptions.workerSrc = (workerMod as { default: string }).default
      pdfWorkerInited = true
    }
    const data = new Uint8Array(await file.arrayBuffer())
    const pdf = await pdfjs.getDocument({ data }).promise
    try {
      const parts: string[] = []
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p)
        const tc = await page.getTextContent()
        const chunks: string[] = []
        for (const item of tc.items) {
          if (item && typeof item === 'object' && 'str' in item) {
            chunks.push(String((item as { str?: string }).str ?? ''))
          }
        }
        parts.push(chunks.join(' '))
      }
      return parts.join('\n').trim()
    } finally {
      await pdf.destroy()
    }
  }
  throw new Error('不支持的文件类型')
}
