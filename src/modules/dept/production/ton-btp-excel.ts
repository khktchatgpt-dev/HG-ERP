import ExcelJS from 'exceljs'
import type { LuanChuyenPayload } from './transfer-docs.service'
import {
  chanCot,
  nhanHan,
  tang1,
  tachLenh,
  tang2,
  type CotTon,
  type HangTon,
  type TonXem,
} from '@/lib/ton-btp'

/**
 * EXCEL màn Tồn BTP (bản vẽ v2 69sM3sD119keYVSkNBLa7e, Q5 duyệt 10/12/2026) — xuất
 * ĐÚNG tầng đang xem: không `lsxId` = tầng 1 (lệnh × công đoạn, xếp theo hạn
 * xuất), có = tầng 2 (mã SP × công đoạn của lệnh đó). Dựng bằng CÙNG `tang1` /
 * `tang2` với màn, nên số trong file = số trong ô. Ô tìm của màn không áp vào file
 * (file luôn đủ hàng của tầng). Mỗi cột công đoạn một đơn vị — không cột tổng ngang.
 */
const NUM_FMT = '#,##0.##'
const fmtD = (d: string) => d.split('-').reverse().join('/')

export async function buildTonBtpExcel(
  p: Pick<LuanChuyenPayload, 'ton' | 'lsx' | 'stages' | 'sp' | 'today'>,
  lsxId: string | null,
  xem: TonXem,
): Promise<{ buf: Buffer; ten: string }> {
  const codes = p.stages.map((s) => s.code)
  const label = new Map(p.stages.map((s) => [s.code, s.label]))
  const lenhOf = new Map(p.lsx.map((l) => [l.id, l]))
  const soLa =
    xem === 'ton' ? 'Tồn (chờ giao + đang giao đi)' : 'Chờ giao (làm xong − đã giao)'

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Ton BTP')

  type Cot = {
    th: string
    w: number
    so?: boolean
    v: (h: HangTon) => string | number | null
  }
  let hangs: HangTon[]
  let cols: CotTon[]
  let dau: Cot[]
  let tieuDe: string
  let ten: string

  if (!lsxId) {
    ;({ hangs, cols } = tang1(p.ton, p.lsx, codes, xem))
    dau = [
      {
        th: 'Lệnh',
        w: 14,
        v: (h) => tachLenh(h.nhan, lenhOf.get(h.key)?.customer_name).ma,
      },
      { th: 'Khách', w: 28, v: (h) => lenhOf.get(h.key)?.customer_name || '' },
      {
        th: 'Hạn xuất',
        w: 12,
        v: (h) => {
          const s = lenhOf.get(h.key)?.ship_date
          return s ? fmtD(s) : ''
        },
      },
      {
        th: '',
        w: 13,
        v: (h) => nhanHan(lenhOf.get(h.key)?.ship_date ?? null, p.today)?.chu ?? '',
      },
      { th: 'Mã SP còn hàng', w: 10, so: true, v: (h) => h.so_sp },
    ]
    tieuDe = 'TỒN BÁN THÀNH PHẨM — tất cả lệnh đang chạy'
    ten = `ton-btp_${p.today}.xlsx`
  } else {
    const l = lenhOf.get(lsxId)
    ;({ hangs, cols } = tang2(p.ton, lsxId, codes, xem))
    const spOf = new Map(
      p.sp.filter((s) => s.lsx_id === lsxId).map((s) => [s.product_code, s]),
    )
    dau = [
      { th: 'Mã SP', w: 15, v: (h) => h.nhan },
      { th: 'Tên sản phẩm', w: 40, v: (h) => spOf.get(h.key)?.name ?? '' },
      { th: 'Mã khách', w: 13, v: (h) => spOf.get(h.key)?.customer_code ?? '' },
      { th: 'SL đơn', w: 9, so: true, v: (h) => spOf.get(h.key)?.qty ?? null },
    ]
    tieuDe = `TỒN BÁN THÀNH PHẨM — lệnh ${l?.code ?? lsxId}${
      l?.ship_date ? ` · hạn xuất ${fmtD(l.ship_date)}` : ''
    }`
    ten = `ton-btp_${(l?.code ?? 'lenh').replace(/[^\w-]+/g, '-')}_${p.today}.xlsx`
  }

  dau.forEach((c, i) => (ws.getColumn(i + 1).width = c.w))
  cols.forEach((_, i) => (ws.getColumn(dau.length + i + 1).width = 13))

  ws.addRow([`${tieuDe} (xuất ${fmtD(p.today)})`]).font = { bold: true, size: 12 }
  ws.addRow([
    `Số trong ô: ${soLa} · mỗi cột công đoạn một đơn vị — cộng dọc được, KHÔNG cộng ngang (cái ≠ cụm)`,
  ]).font = { italic: true, color: { argb: 'FF666666' } }
  const h = ws.addRow([
    ...dau.map((c) => c.th),
    ...cols.map((c) => `${label.get(c.stage) ?? c.stage} (${c.unit})`),
  ])
  h.font = { bold: true }
  h.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF1FC' } }
    c.border = { bottom: { style: 'thin' } }
  })
  ws.views = [{ state: 'frozen', ySplit: 3 }]

  const soCot = [
    ...dau.flatMap((c, i) => (c.so ? [i + 1] : [])),
    ...cols.map((_, i) => dau.length + i + 1),
  ]
  const dinhDang = (row: ExcelJS.Row) => {
    for (const c of soCot) {
      const cell = row.getCell(c)
      cell.numFmt = NUM_FMT
      cell.alignment = { horizontal: 'right' }
    }
  }
  for (const hg of hangs) {
    const row = ws.addRow([
      ...dau.map((c) => c.v(hg)),
      ...cols.map((c) => hg.o[c.key]?.qty ?? null),
    ])
    dinhDang(row)
    cols.forEach((c, i) => {
      if (hg.o[c.key]?.am)
        row.getCell(dau.length + i + 1).font = { color: { argb: 'FFB0241A' } }
    })
  }
  const chan = chanCot(hangs)
  const f = ws.addRow([
    `${hangs.length} ${lsxId ? 'mã SP' : 'lệnh'}`,
    ...dau
      .slice(1)
      .map((c, i) =>
        !lsxId && i === dau.length - 2
          ? hangs.reduce((a, x) => a + x.so_sp, 0)
          : c.so
            ? null
            : '',
      ),
    ...cols.map((c) => chan[c.key] ?? null),
  ])
  f.font = { bold: true }
  dinhDang(f)

  const out = await wb.xlsx.writeBuffer()
  return { buf: Buffer.from(out as ArrayBuffer), ten }
}
