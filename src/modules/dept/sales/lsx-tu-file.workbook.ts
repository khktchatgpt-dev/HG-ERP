import ExcelJS from 'exceljs'
import { cellValue, type EmbeddedImage } from '@/modules/dept/technical/bom-workbook'
import type { Grid } from '@/lib/lsx-tu-file'

const IMAGE_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
}

/** Ô → chữ: ngày về `YYYY-MM-DD`, GIỮ xuống dòng (quy cách hay viết hai dòng). */
function text(v: ExcelJS.CellValue): string {
  const x = cellValue(v)
  if (x == null) return ''
  if (x instanceof Date) return x.toISOString().slice(0, 10)
  if (typeof x === 'number') return Number.isFinite(x) ? String(x) : ''
  return String(x)
}

export type LsxWorkbook = {
  sheet_name: string
  grid: Grid
  /** Hàng Excel (1-based) → ảnh nhúng có góc trên-trái nằm ở hàng đó (ảnh lớn nhất). */
  images: Map<number, EmbeddedImage>
}

/**
 * Sheet ĐẦU TIÊN của tờ LSX → lưới chữ + ảnh theo hàng. Ô gộp: exceljs trả giá trị ô
 * chủ cho mọi ô trong vùng gộp — hàng tiêu đề nhóm ("HÀNG BÙ HALI") vì thế lặp một
 * chữ, đúng thứ `parseSheet` dựa vào để nhận ra nó.
 */
export async function readLsxWorkbook(buffer: Buffer): Promise<LsxWorkbook> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(buffer as unknown as ArrayBuffer)
  const ws = wb.worksheets[0]
  if (!ws) return { sheet_name: '', grid: [], images: new Map() }
  const grid: Grid = []
  for (let r = 1; r <= ws.rowCount; r++) {
    const row: string[] = []
    ws.getRow(r).eachCell({ includeEmpty: true }, (cell, col) => {
      row[col - 1] = text(cell.value)
    })
    grid.push(Array.from(row, (c) => c ?? ''))
  }
  const images = new Map<number, EmbeddedImage>()
  for (const im of ws.getImages()) {
    const r = Math.floor(im.range.tl.nativeRow) + 1
    const media = wb.getImage(Number(im.imageId)) as unknown as {
      buffer?: Buffer
      extension?: string
    }
    const ext = (media?.extension ?? '').toLowerCase()
    const mime = IMAGE_MIME[ext]
    if (!media?.buffer || !mime) continue
    const prev = images.get(r)
    if (!prev || media.buffer.byteLength > prev.buffer.byteLength)
      images.set(r, { buffer: Buffer.from(media.buffer), extension: ext, mime })
  }
  return { sheet_name: ws.name, grid, images }
}
