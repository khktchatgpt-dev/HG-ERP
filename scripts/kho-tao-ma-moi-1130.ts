/**
 * TẠO MÃ ĐỢT 2 (30/11/2026, chủ dự án: "vật tư chưa có trên ERP thì tạo và cập
 * nhật") — 163 dòng còn lại của bảng dò lại
 * (`tmp-xem/do-lai-vat-tu-chua-co-ma-1129-v2.xlsx`), xét từng dòng theo luật
 * chủ dự án 29/11 "khác số quy cách = khác món": gợi ý lệch số, khác vật liệu
 * (inox 304 ≠ mạ màu), khác đầu (đầu col ≠ tai cà lê), khác màu → tạo mới. Dòng
 * dùng mã có sẵn và dòng còn phân vân nằm ở `tmp-xem/quyet-238.json`, không tạo.
 *
 * Cùng cách với đợt 1 (`kho-tao-ma-moi-1129.ts`, 134 mã): tạo qua ĐÚNG
 * `materialsService.create` (quyền, cổng nhóm, chặn trùng tên chắc chắn, mã tự
 * cấp theo nhóm). Chạy lại an toàn: dòng đã có mã trong file kết quả giữ nguyên.
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/kho-tao-ma-moi-1130.ts [--ghi]
 *
 * Kết quả: `tmp-xem/tao-ma-moi-163-ket-qua.xlsx` (STT bảng dò ↔ mã mới).
 */
import ExcelJS from 'exceljs'
import { existsSync, readFileSync } from 'node:fs'
import { usersRepo } from '@/modules/core/users/users.repo'
import { materialsService } from '@/modules/dept/warehouse/warehouse.service'
import { materialTaxonomy } from '@/modules/dept/warehouse/taxonomy.service'

const ACTOR = 'wh1@hoanggia.de' // trưởng kho Lê Khắc Hào — chủ dự án đồng ý 29/11
const GHI = process.argv.includes('--ghi')
const IN = 'tmp-xem/tao-ma-moi-163.json'
const OUT = 'tmp-xem/tao-ma-moi-163-ket-qua.xlsx'

type Dong = {
  stt: number
  file: string
  ten_excel: string
  dvt: string
  ton: number
  name: string
  nhom: string | null
  unit: string
}

const G = {
  phuKien: 'Phụ kiện nội thất',
  coKhi: 'Cơ khí - vòng bi - khuôn',
  dungCu: 'Dụng cụ cầm tay - lưỡi mũi - nhám',
  han: 'Vật tư hàn - cắt',
  dien: 'Điện - chiếu sáng - điều khiển',
  may: 'Máy móc - thiết bị',
  baoBi: 'Bao bì - đóng gói - tem nhãn',
  ong: 'Ống - van - khí nén - thủy lực',
}

/** Nhóm sửa tay (theo STT bảng dò) — đoán theo chữ đầu tên đã xếp sai. */
const NHOM: Record<number, string> = {
  30: G.phuKien, // Pen (ben) hơi — đợt 1 xếp Ben hơi vào Phụ kiện (đoán Mút)
  34: G.dungCu, // Cảo 8 inch (đoán Mút)
  54: G.phuKien, // Vật tư rời bàn vuông (đoán Sắt thép)
  55: G.may, // Băng tải con lăn (đoán Dụng cụ)
  117: G.baoBi, // Dây ruy băng cột vật tư (đoán Điện)
  120: G.may, // Thanh truyền con lăn (đoán Bao bì)
  178: G.coKhi, // Đồng đỏ đặc (đoán Dụng cụ)
  191: G.dungCu, // Dây chằng hàng (đoán Điện)
  192: G.dien, // Đầu coi van điện lò sấy (đoán Dụng cụ)
  202: G.ong, // Lọc tách nước khí nén (đoán Máy)
  292: G.han, // Típ dẫn dây súng hàn laser (đoán Dụng cụ)
  311: G.han, // Típ hàn mig
  314: G.han,
  319: G.ong, // RN 27 RT 13 (đoán Sắt thép)
  322: G.dungCu, // Đế máy chà nhám (đoán Điện)
  327: G.dungCu, // Chén mài bê tông (đoán Sắt thép)
  329: G.phuKien, // Vòng đỡ dù (đoán Bu lông)
  330: G.phuKien, // Đế vuông 80 bàn Dining (đoán Sắt thép)
  331: G.dungCu, // Thanh nối dài máy mài (đoán Bao bì)
  356: G.dungCu, // Đế đĩa chà đá (đoán Điện)
}

/** Lỗi chính tả rõ ràng (theo STT). Không đổi nghĩa, không đoán viết tắt. */
const TEN: Record<number, string> = {
  50: 'Dao phay kim cương 8x25 (Bảo Phú Tài)', // "lim cương"
  154: 'Bulon 6x35x12 inox đen ren inch', // "inon"
  198: 'Bộ bi nhựa+Nút bịt phi 25 có bulon 6 (tấm chắn) nâu', // "Nút bị"
  127: 'Tán ngang 6x7.5 màu',
  324: 'Bulon 8x45x15 inox 304',
  332: 'Long đền sắt 8x16x1 ly trắng',
}

/** ĐVT sửa tay (theo STT). */
const DVT: Record<number, string> = {
  13: 'Cái', // Gót tăng đơ phi 25 bulon 8x20 — Excel để trống
}

async function main() {
  const rows = JSON.parse(readFileSync(IN, 'utf8')) as Dong[]
  const tax = await materialTaxonomy()
  const nhomOk = new Set(tax.groups.map((g) => g.name))
  const dvtOk = new Set(tax.units.map((u) => u.toLowerCase()))

  const ke = rows.map((r) => ({
    ...r,
    name: TEN[r.stt] ?? r.name,
    nhom: NHOM[r.stt] ?? r.nhom,
    unit: DVT[r.stt] ?? r.unit,
  }))
  const vuong: string[] = []
  for (const r of ke) {
    if (!r.nhom || !nhomOk.has(r.nhom)) vuong.push(`STT ${r.stt} "${r.name}": nhóm "${r.nhom}" không có trong danh mục nhóm`) // prettier-ignore
    if (!r.unit) vuong.push(`STT ${r.stt} "${r.name}": thiếu ĐVT`)
    else if (!dvtOk.has(r.unit.toLowerCase())) console.log(`  (ĐVT mới, danh mục ĐVT chưa có: "${r.unit}" — STT ${r.stt})`) // prettier-ignore
  }
  console.log(`${ke.length} dòng · vướng ${vuong.length}`)
  for (const v of vuong) console.log('  · ' + v)
  if (vuong.length) throw new Error('Gỡ vướng trước')
  if (!GHI) {
    const theoNhom: Record<string, number> = {}
    for (const r of ke) theoNhom[r.nhom!] = (theoNhom[r.nhom!] ?? 0) + 1
    console.log(theoNhom)
    console.log('CHẠY THỬ — chưa tạo mã nào. Thêm --ghi để tạo.')
    return
  }

  const actor = await usersRepo.findByEmail(ACTOR)
  if (!actor) throw new Error(`Không có tài khoản ${ACTOR}`)
  const kq: { r: (typeof ke)[number]; code: string; trang_thai: string }[] = []
  // Chạy lại: dòng đã có mã ở lượt trước GIỮ NGUYÊN kết quả, chỉ tạo dòng còn trống.
  const truoc = new Map<number, { code: string; trang_thai: string }>()
  if (existsSync(OUT)) {
    const cu = new ExcelJS.Workbook()
    await cu.xlsx.readFile(OUT)
    cu.getWorksheet('Mã mới')?.eachRow((row, i) => {
      const code = String(row.getCell(4).value ?? '').trim()
      if (i > 1 && code) truoc.set(Number(row.getCell(1).value), { code, trang_thai: String(row.getCell(9).value) }) // prettier-ignore
    })
  }
  for (const r of ke) {
    const da = truoc.get(r.stt)
    if (da) {
      kq.push({ r, ...da })
      continue
    }
    try {
      const m = await materialsService.create(actor, {
        name: r.name,
        unit: r.unit,
        group_name: r.nhom,
        note: `Tạo từ sổ Excel Kho 30/11/2026 (${r.file}: "${r.ten_excel}") để nạp tồn mốc 30/11`,
      } as never)
      kq.push({ r, code: m.code, trang_thai: 'Tạo mới' })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      const da = /đã có trong danh mục: (\S+)/.exec(msg)
      kq.push({
        r,
        code: da?.[1] ?? '',
        trang_thai: da ? 'Đã có sẵn (không tạo lại)' : `LỖI: ${msg}`,
      })
    }
  }

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Mã mới', { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.columns = [
    { header: 'STT bảng dò', width: 10 },
    { header: 'File', width: 12 },
    { header: 'Tên trong Excel Kho', width: 44 },
    { header: 'MÃ', width: 12 },
    { header: 'Tên trên ERP', width: 44 },
    { header: 'ĐVT', width: 8 },
    { header: 'Nhóm', width: 30 },
    { header: 'Tồn Excel (29/11)', width: 14 },
    { header: 'Kết quả', width: 30 },
  ]
  for (const { r, code, trang_thai } of kq)
    ws.addRow([
      r.stt,
      r.file,
      r.ten_excel,
      code,
      r.name,
      r.unit,
      r.nhom,
      r.ton,
      trang_thai,
    ])
  ws.getRow(1).font = { bold: true }
  await wb.xlsx.writeFile(OUT)
  const dem: Record<string, number> = {}
  for (const k of kq) {
    const t = k.trang_thai.startsWith('LỖI') ? 'Lỗi' : k.trang_thai
    dem[t] = (dem[t] ?? 0) + 1
  }
  console.log(dem, '→', OUT)
  for (const k of kq.filter((x) => x.trang_thai.startsWith('LỖI')))
    console.log('  ' + k.r.stt + ' ' + k.trang_thai)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
