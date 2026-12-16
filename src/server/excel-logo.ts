import type ExcelJS from 'exceljs'
import { LOGO_PNG_BASE64, LOGO_PNG_H, LOGO_PNG_W } from './brand-logo.data'

/**
 * Chèn logo công ty vào đầu tờ Excel (16/12/2026) — cùng logo với phiếu in.
 *
 * Đầu tờ Excel viết tên công ty vào ô gộp từ cột A, nên logo đặt nổi sẽ đè lên
 * chữ. Cách ở đây: logo nổi sát mép trái các dòng đầu tờ, còn chữ của những ô
 * đó được THỤT (`alignment.indent`) đúng bằng bề ngang logo. Không chèn cột,
 * không thêm dòng → số dòng/cột của bảng bên dưới giữ nguyên.
 *
 * Thụt thì khối chữ hẹp đi ~130px: dòng nào ước không còn vừa (địa chỉ, dòng
 * MST · SĐT · Fax của đơn đặt hàng) được cho XUỐNG DÒNG và dòng đó cao thêm —
 * giống phiếu in khổ dọc, địa chỉ xuống hai dòng. Không xuống dòng thì Excel
 * CẮT chữ ở mép ô gộp (đo 16/12: "Cát Nh…", "Fax: +84 56 38…").
 */

/**
 * Một bậc thụt của Excel tính bằng px (Calibri 11, 100%). Đo bằng Excel thật
 * 16/12/2026: 14 bậc → chữ bắt đầu ở ~138px, tức ~9,7px/bậc; lấy 10 cho tròn.
 */
export const PX_MOI_BAC_THUT = 10

const EMU_MOI_PX = 9525

/** Excel đổi bề ngang cột (đơn vị ký tự) ra px như sau với phông mặc định. */
const pxCot = (w: number | undefined) => Math.trunc((w ?? 8.43) * 7 + 5)
/** Dòng không đặt chiều cao = 15pt. */
const pxDong = (h: number | undefined) => ((h ?? 15) * 4) / 3

export type LogoExcel = {
  /** Dòng đầu tiên của đầu tờ (1-based). */
  dong: number
  /** Số dòng đầu tờ logo đứng cạnh — logo cao vừa khít các dòng này. */
  soDong: number
  /** Ô chứa chữ phải thụt sang phải để nhường chỗ cho logo. */
  oThut: ExcelJS.Cell[]
  /** Cột cuối của khối chữ công ty (ô gộp từ cột 1 tới đây) — để biết còn vừa không. */
  denCot: number
  /** Trần chiều cao logo (px). Mặc định 44px — gần cỡ 40px trên phiếu in. */
  caoToiDa?: number
}

/** Kích thước logo + số bậc thụt — tách riêng để test không cần dựng workbook. */
export function doLogo(caoKhung: number, caoToiDa = 44) {
  const cao = Math.max(16, Math.min(caoToiDa, caoKhung - 6))
  const rong = Math.round((cao * LOGO_PNG_W) / LOGO_PNG_H)
  // +12px: 4px lề trái của logo + ~8px khe giữa logo và chữ.
  const bac = Math.ceil((rong + 12) / PX_MOI_BAC_THUT)
  return { cao, rong, bac }
}

/**
 * Ước bề ngang (px) của một dòng chữ Calibri cỡ `pt`. Trung bình ~0,55 em mỗi ký
 * tự (chữ HOA rộng hơn — tính 0,68 em). Chỉ dùng để quyết có xuống dòng không,
 * nên ước DƯ một chút là đúng hướng: xuống dòng thừa chỉ tốn chiều cao, thiếu
 * thì chữ bị cắt.
 */
export function uocRongChu(s: string, pt = 11): number {
  const em = (pt * 4) / 3
  let w = 0
  for (const ch of s) w += ch !== ch.toLowerCase() ? 0.68 : 0.55
  return w * em
}

export function chenLogoExcel(
  wb: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  { dong, soDong, oThut, denCot, caoToiDa }: LogoExcel,
): void {
  // Cỡ logo theo khung TRƯỚC khi xuống dòng: xuống dòng chỉ làm khung cao thêm,
  // nên logo không bao giờ tràn khung; còn bậc thụt phải biết bề ngang logo trước.
  let caoKhung = 0
  for (let r = dong; r < dong + soDong; r++) caoKhung += pxDong(ws.getRow(r).height)
  const { cao, rong, bac } = doLogo(caoKhung, caoToiDa)

  let rongKhoi = 0
  for (let c = 1; c <= denCot; c++) rongKhoi += pxCot(ws.getColumn(c).width)
  const conLai = rongKhoi - bac * PX_MOI_BAC_THUT - 6

  for (const o of oThut) {
    const pt = o.font?.size ?? 11
    const chu = typeof o.value === 'string' ? o.value : ''
    // Chỉ ô GỘP mới được xuống dòng: ô thường đang tràn sang ô bên, bật xuống
    // dòng là chữ bị ép vào bề ngang mỗi cột A.
    const tran = o.isMerged && uocRongChu(chu, pt) > conLai
    o.alignment = {
      ...o.alignment,
      horizontal: 'left',
      vertical: 'middle',
      indent: bac,
      ...(tran ? { wrapText: true } : {}),
    }
    if (tran) {
      const row = ws.getRow(Number(o.row))
      row.height = Math.max(row.height ?? 15, Math.ceil(pt * 1.3 * 2 + 2))
    }
  }

  // Khung sau khi xuống dòng — để căn logo giữa theo chiều dọc.
  caoKhung = 0
  for (let r = dong; r < dong + soDong; r++) caoKhung += pxDong(ws.getRow(r).height)

  const id = wb.addImage({ base64: LOGO_PNG_BASE64, extension: 'png' })
  const cotA = pxCot(ws.getColumn(1).width)
  // Căn giữa dọc theo cả khung: đi qua từng dòng tới chỗ logo bắt đầu.
  // `tl` là chỉ số ô 0-based + phần lẻ của CHÍNH ô đó.
  let lech = (caoKhung - cao) / 2
  let dongTl = dong
  while (dongTl < dong + soDong - 1 && lech >= pxDong(ws.getRow(dongTl).height)) {
    lech -= pxDong(ws.getRow(dongTl).height)
    dongTl++
  }
  // Ghi thẳng toạ độ EMU (1px = 9525). Đưa phần lẻ (`col: 0.1`) thì exceljs tự
  // đổi theo một bề ngang cột cố định của nó: lề 4px ra 0,5px, logo dính mép ô
  // và chữ "H" bị cắt (đo 16/12/2026).
  ws.addImage(id, {
    tl: {
      nativeCol: 0,
      nativeColOff: Math.round(Math.min(4, cotA / 4) * EMU_MOI_PX),
      nativeRow: dongTl - 1,
      nativeRowOff: Math.round(lech * EMU_MOI_PX),
    } as unknown as ExcelJS.Anchor,
    ext: { width: rong, height: cao },
    editAs: 'oneCell',
  })
}
