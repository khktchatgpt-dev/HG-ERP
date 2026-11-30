/**
 * TẠO MÃ CHO VẬT TƯ KHO CÓ TỒN MÀ ERP CHƯA CÓ (29/11/2026, chủ dự án: "tạo luôn
 * 134 mã điền sẵn").
 *
 * Nguồn: `tmp-xem/tao-ma-moi-134.json` — 134 dòng bảng dò lại
 * (`tmp-xem/do-lai-vat-tu-chua-co-ma-1129-v2.xlsx`) mang "Chưa có — tạo mới" vì
 * danh mục KHÔNG có mã nào cùng bộ số quy cách (luật chủ dự án 29/11: khác quy
 * cách là khác món). Tên = "Tên chuẩn đề xuất", ĐVT theo Excel (chữ hoa như danh
 * mục), nhóm đoán theo chữ đầu + SỬA TAY bên dưới.
 *
 * Tạo qua ĐÚNG `materialsService.create` (quyền, cổng nhóm, chặn trùng tên chắc
 * chắn, mã tự cấp theo nhóm) — không chèn thẳng bảng. Chạy lại an
 * toàn: mã đã tạo thì service trả Conflict "đã có trong danh mục: <mã>", script
 * ghi nhận mã đó chứ không tạo lần hai.
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/kho-tao-ma-moi-1129.ts [--ghi]
 *
 * Kết quả: `tmp-xem/tao-ma-moi-134-ket-qua.xlsx` (STT bảng dò ↔ mã mới) — lượt
 * nạp tồn 2 đọc file này.
 */
import ExcelJS from 'exceljs'
import { existsSync, readFileSync } from 'node:fs'
import { usersRepo } from '@/modules/core/users/users.repo'
import { materialsService } from '@/modules/dept/warehouse/warehouse.service'
import { materialTaxonomy } from '@/modules/dept/warehouse/taxonomy.service'

const ACTOR = 'wh1@hoanggia.de' // trưởng kho Lê Khắc Hào — chủ dự án đồng ý 29/11
const GHI = process.argv.includes('--ghi')
const OUT = 'tmp-xem/tao-ma-moi-134-ket-qua.xlsx'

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
  son: 'Sơn - keo - hoá chất',
  dien: 'Điện - chiếu sáng - điều khiển',
  baoHo: 'Văn phòng - nội bộ - bảo hộ',
  may: 'Máy móc - thiết bị',
}

/** Nhóm sửa tay (theo STT bảng dò) — đoán theo chữ đầu tên đã xếp sai. */
const NHOM: Record<number, string> = {
  37: G.dungCu, // Bi đá mài cáp (đoán Bao bì)
  39: G.phuKien, // Vật tư rời ghế bank … P340 (đoán Sắt thép)
  101: G.phuKien,
  111: G.phuKien,
  199: G.phuKien,
  264: G.phuKien, // Vật tư giường ashley
  48: G.coKhi, // Bộ gá xi lanh khí mài (đoán Điện)
  74: G.han, // Boar máy hàn chập (chưa đoán)
  91: G.han, // Vòng đệm … súng hàn laser (đoán Bu lông)
  106: G.han,
  124: G.han, // Kẹp định vị phôi hàn (đoán Bu lông)
  112: G.son, // Màu PM-39 Rosco (đoán Cơ khí)
  121: G.son,
  114: G.son, // thuốc diệt côn trùng / chuột / ruồi / muỗi (đoán Dụng cụ)
  217: G.son,
  278: G.son,
  321: G.son,
  172: G.may, // Bình phun thuốc điện (đoán Sơn)
  207: G.baoHo, // Tất da chân (chưa đoán)
  209: G.baoHo, // Bao tay chống cắt (chưa đoán)
  218: G.dungCu, // Thanh nam châm treo đồ (đoán Bao bì)
  229: G.dungCu, // Đầu vít PH 2x90 = mũi vít (đoán Bu lông)
  234: G.dungCu, // Đế gai máy chà nhám (đoán Điện)
  238: G.dungCu,
  270: G.dungCu, // Dây thông cống (đoán Điện)
  309: G.dungCu, // Chén mài đá (đoán Sắt thép)
  334: G.dungCu, // Túi đồ nghề (đoán Bao bì)
  241: G.dien, // Công tắc máy siêu tốc (chưa đoán)
  250: G.dungCu, // Nhiệt kế laser (chưa đoán)
  340: G.dien, // Diode cầu (chưa đoán)
}

/** Lỗi chính tả rõ ràng (theo STT). Không đổi nghĩa, không đoán viết tắt. */
const TEN: Record<number, string> = {
  241: 'Công tắc máy siêu tốc VT 18166',
  42: 'Long đền nhựa 8x24x5 đen',
  188: 'Vít 4.6x25 đầu dù ren gỗ inox 304',
  268: 'Nhám tròn 1T2 cát 150',
  301: 'Long đền 6x20x1.2 inox 201',
  304: 'Mũi phay 8 (Router) 2 cánh 12x8x30',
}

/** ĐVT sửa tay (theo STT). */
const DVT: Record<number, string> = {
  4: 'Cái', // Thùng nhựa bàn vuông ibiza — Excel để trống
  278: 'Gói', // "gói" → chữ hoa như danh mục
}

async function main() {
  const rows = JSON.parse(readFileSync('tmp-xem/tao-ma-moi-134.json', 'utf8')) as Dong[]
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
  /*
    Chạy lại: dòng đã có mã ở lượt trước GIỮ NGUYÊN kết quả, chỉ tạo dòng còn trống
    (lượt 29/11: 11 dòng hỏng vì `maxCodeNo` cấp trùng VT-0001 — đã sửa ở repo).
  */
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
        note: `Tạo từ sổ Excel Kho 29/11/2026 (${r.file}: "${r.ten_excel}") để nạp tồn mốc 30/11`,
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
  for (const k of kq) dem[k.trang_thai.startsWith('LỖI') ? 'Lỗi' : k.trang_thai] = (dem[k.trang_thai.startsWith('LỖI') ? 'Lỗi' : k.trang_thai] ?? 0) + 1 // prettier-ignore
  console.log(dem, '→', OUT)
  for (const k of kq.filter((x) => x.trang_thai.startsWith('LỖI')))
    console.log('  ' + k.r.stt + ' ' + k.trang_thai)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
