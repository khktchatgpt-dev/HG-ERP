import { assertAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import { supplyRepo } from '@/modules/dept/supply/supply.repo'
import { syncShipmentsFromReceipts } from '@/modules/dept/supply/po-shipments.sync'
import { BadRequest, Conflict, NotFound } from '@/server/http'
import {
  chieuCua,
  doiThongTinXuat,
  ghepBenNhan,
  ghepGhiChu,
  phanLayRa,
  soSanhSua,
  tachBenNhan,
  tachGhiChu,
  tomTatThongTin,
  vuongSuaXuat,
  type DauXuat,
  type LoaiSua,
} from '@/lib/kho-sua-phieu'
import { gopMa } from '@/lib/phieu-nhap-cho'
import { isoToVn as dmy } from '@/lib/date-vn'
import { docsRepo, onHandMany, stockByBin, type WarehouseDoc } from './stock.repo'
import { suaPhieuRepo, type LichSuSua } from './sua-phieu.repo'
import { noiNhanRepo } from './noi-nhan.repo'
import { deNghiRepo } from './de-nghi.repo'
import { capNhatTheoSoKho } from './de-nghi.so-kho'

const lam6 = (n: number) => Math.round(n * 1e6) / 1e6

/**
 * Phiếu còn sửa TẠI CHỖ được: đã ghi sổ, không là / không bị đảo, chưa thuộc kỳ kho đã
 * chốt (trigger 0300 chỉ canh ngày + trạng thái của `warehouse_docs`, sửa dòng sổ hay đầu
 * phiếu đi vòng qua nó nên kiểm ở đây). Dùng chung cho sửa số lượng và sửa thông tin.
 */
async function kiemConSua(doc: WarehouseDoc, loai: LoaiSua): Promise<void> {
  if (doc.status !== 'posted') throw BadRequest('Phiếu chưa ghi sổ — không có gì để sửa')
  if (doc.reversal_of_doc_id) throw BadRequest('Đây là phiếu đảo — không sửa được')
  const dao = await docsRepo.findReversalOf(doc.id)
  if (dao) throw BadRequest(`Phiếu đã được đảo bởi ${dao.code} — sửa trên phiếu đang hiệu lực`) // prettier-ignore
  const khoa = await suaPhieuRepo.ngayKhoa()
  if (khoa && doc.doc_date && doc.doc_date <= khoa)
    throw Conflict(
      `Phiếu ngày ${dmy(doc.doc_date)} thuộc kỳ kho đã chốt đến ${dmy(khoa)} — nhờ Kế toán trưởng mở lại kỳ, hoặc ${loai === 'receipt' ? 'dùng Điều chỉnh chênh lệch' : 'lập phiếu xuất / nhập lại'} (phiếu mới mang ngày hôm nay).`,
      'KHO_KHOA',
    )
}

/** Đầu phiếu xuất hiện tại, theo hình hộp "Sửa thông tin" (nơi · người lấy · ghi chú tự do). */
function dauHienTai(d: {
  recipient_id: string | null
  noi_ten: string | null
  counterparty: string | null
  note: string | null
}): DauXuat & { dau: string | null; ghi_chu: string } {
  const b = tachBenNhan(d.counterparty)
  const g = tachGhiChu(d.note)
  return {
    recipient_id: d.recipient_id,
    noi: b.noi || d.noi_ten || '',
    nguoi_lay: b.nguoi_lay,
    note: d.note,
    dau: g.dau,
    ghi_chu: g.tu_do,
  }
}

/**
 * SỬA SỐ LƯỢNG PHIẾU NHẬP TẠI CHỖ (09/12/2026, chủ dự án duyệt đề xuất): đổi số
 * NGAY trên dòng sổ của phiếu — không sinh phiếu đảo / điều chỉnh. Tồn, "đã về" của
 * đơn mua, giá trị phiếu tự tính lại vì đều cộng từ dòng sổ. Số gốc chỉ còn ở lịch
 * sử sửa (0317), nên MỌI lượt lưu ghi một dòng lịch sử.
 *
 * Chặn: phiếu đã đảo / là phiếu đảo / chưa ghi sổ; phiếu thuộc kỳ đã chốt (trigger
 * 0300 chỉ canh `warehouse_docs`, sửa dòng sổ đi vòng qua nó nên kiểm ở đây); lấy
 * thêm ra khỏi kho nhiều hơn tồn còn (phiếu nhập: bớt số mà hàng đã xuất dùng;
 * phiếu xuất: tăng số mà kho không đủ); dòng có QC loại; mọi dòng về 0 (→ Đảo).
 *
 * PHIẾU XUẤT (12/12/2026): cùng đường, chỉ phiếu người lập ở màn Xuất hàng
 * (`vuongSuaXuat`). Tăng số xuất chỉ kiểm TỒN (chốt cứng lúc lập phiếu), không kiểm
 * phần đang giữ cho lệnh khác — lúc lập phiếu đó cũng chỉ là cảnh báo bỏ qua được,
 * còn lượt sửa đã có vết ở lịch sử sửa. Đơn giá xuất không cần tính lại: trước khi
 * chốt kỳ dòng xuất không mang giá (bình quân tháng tính lúc chốt), sau chốt thì
 * phiếu bị khoá.
 */
export const suaPhieuService = {
  async suaSoLuong(
    user: User,
    docId: string,
    input: { lines: { id: string; qty: number }[]; reason?: string | null },
  ): Promise<{ tom_tat: string }> {
    await assertAction(user, 'warehouse.stock.write')
    const doc = await docsRepo.findById(docId)
    if (!doc) throw NotFound('Phiếu không tồn tại')
    if (doc.kind !== 'receipt' && doc.kind !== 'issue')
      throw BadRequest('Chỉ sửa số lượng tại chỗ cho phiếu nhập và phiếu xuất')
    const loai = doc.kind
    await kiemConSua(doc, loai)

    const tatCa = await suaPhieuRepo.dongPhieu(docId)
    if (loai === 'issue') {
      const vuong = vuongSuaXuat(tatCa)
      if (vuong) throw BadRequest(vuong)
    }
    const dong = tatCa.filter((d) => d.direction === chieuCua(loai))
    const theoId = new Map(dong.map((d) => [d.id, d]))
    const go: Record<string, string> = {}
    for (const l of input.lines) {
      if (!theoId.has(l.id)) throw BadRequest('Dòng không thuộc phiếu này')
      go[l.id] = String(l.qty)
    }
    const { doi, chan, tomTat } = soSanhSua(dong, go)
    if (chan) throw BadRequest(chan)

    // Lấy thêm ra khỏi kho — tồn phải còn đủ (giống điều kiện Đảo / lập phiếu xuất).
    const layRa = phanLayRa(
      doi.map((d) => ({ ...d, material_id: theoId.get(d.id)!.material_id })),
      loai,
    )
    if (layRa.size > 0) {
      const onHand = await onHandMany([...layRa.keys()])
      const thieu = [...layRa].filter(([m, q]) => q > (onHand.get(m) ?? 0) + 1e-9)
      if (thieu.length > 0) {
        const ten = (m: string) => dong.find((d) => d.material_id === m)?.code ?? m
        const con = (m: string) => onHand.get(m) ?? 0
        throw Conflict(
          loai === 'receipt'
            ? `Hàng đã xuất dùng, không bớt được: ${thieu.map(([m, q]) => `${ten(m)} cần bớt ${q}, tồn còn ${con(m)}`).join('; ')}. Thu hồi hoặc sửa phiếu xuất trước.`
            : `Kho không đủ để xuất thêm: ${thieu.map(([m, q]) => `${ten(m)} cần thêm ${q}, tồn còn ${con(m)}`).join('; ')}. Nhập hàng trước, hoặc giữ số cũ.`,
          'SUA_PHIEU_THIEU_TON',
        )
      }
    }
    if (loai === 'receipt' && layRa.size > 0) {
      // Dòng khu chờ (khoá) bớt từ khu chờ — khu chờ phải còn đủ.
      const khoaDoi = doi.filter((d) => {
        const r = theoId.get(d.id)!
        return r.stock_status === 'blocked' && d.sau < d.truoc
      })
      if (khoaDoi.length > 0) {
        const o = await stockByBin({ material_ids: [...new Set(khoaDoi.map((d) => theoId.get(d.id)!.material_id))] }) // prettier-ignore
        const het = khoaDoi.filter((d) => {
          const r = theoId.get(d.id)!
          const co = o.find((x) => x.material_id === r.material_id && (x.bin_id ?? null) === r.bin_id && x.stock_status === 'blocked')?.qty ?? 0 // prettier-ignore
          return d.truoc - d.sau > co + 1e-6
        })
        if (het.length > 0)
          throw Conflict(
            `Hàng khu chờ của ${het.map((d) => d.code).join(', ')} đã mở khoá hoặc trả NCC — không bớt được trên phiếu.`,
            'SUA_PHIEU_KHU_CHO',
          )
      }
    }

    for (const d of doi) {
      const r = theoId.get(d.id)!
      if (d.sau === 0) {
        await suaPhieuRepo.xoaDong(d.id)
        continue
      }
      const ti = d.sau / r.qty
      await suaPhieuRepo.doiSo(d.id, {
        qty: d.sau,
        // Đơn vị gõ (0314) và Kg cân đi theo tỉ lệ — số trên phiếu in khớp số sổ.
        ...(r.factor_entered ? { qty_entered: lam6(d.sau / r.factor_entered) } : {}),
        ...(r.qty2_actual != null ? { qty2_actual: lam6(r.qty2_actual * ti) } : {}),
      })
    }

    await suaPhieuRepo.ghiLichSu({
      doc_id: docId,
      edited_by: user.id,
      reason: input.reason?.trim() || null,
      changes: doi,
      summary: tomTat,
    })

    // Đơn mua / đợt giao / đề nghị mua tính lại theo sổ mới (như sau khi đảo).
    const sua = doi.map((d) => theoId.get(d.id)!)
    const poLineIds = gopMa(sua.map((r) => r.po_line_id))
    if (poLineIds.length > 0) {
      for (const poId of await supplyRepo.poIdsByLineIds(poLineIds)) {
        await supplyRepo.refreshStatusFromReceipts(poId)
        await syncShipmentsFromReceipts(poId)
      }
    }
    const dnm = gopMa(sua.map((r) => r.purchase_request_line_id))
    if (dnm.length > 0) await capNhatTheoSoKho(await deNghiRepo.requestIdsOfLines(dnm))

    return { tom_tat: tomTat }
  },

  /**
   * SỬA THÔNG TIN PHIẾU XUẤT TẠI CHỖ (12/12/2026, chủ dự án: "Có, làm thêm"): nơi nhận,
   * người lấy, ghi chú — không đổi tồn, không đổi giá; mỗi lượt lưu một dòng lịch sử sửa
   * (0317, `changes.loai = 'thong-tin'`). Cùng cửa với Sửa số lượng: phiếu người lập ở
   * màn Xuất hàng, còn hiệu lực, chưa thuộc kỳ đã chốt. Dấu "[Vượt khả dụng] …" trong
   * ghi chú (vết xuất lấn phần giữ) được giữ dù người dùng không thấy nó trong ô.
   */
  async suaThongTinXuat(
    user: User,
    docId: string,
    input: {
      recipient_id: string | null
      nguoi_lay: string
      note: string
      reason?: string | null
    },
  ): Promise<{ tom_tat: string }> {
    await assertAction(user, 'warehouse.stock.write')
    const doc = await docsRepo.findById(docId)
    if (!doc) throw NotFound('Phiếu không tồn tại')
    if (doc.kind !== 'issue') throw BadRequest('Chỉ sửa thông tin tại chỗ cho phiếu xuất')
    await kiemConSua(doc, 'issue')
    const vuong = vuongSuaXuat(await suaPhieuRepo.dongPhieu(docId))
    if (vuong) throw BadRequest(vuong)
    const cu = await suaPhieuRepo.dauXuat(docId)
    if (!cu) throw NotFound('Phiếu không tồn tại')
    const truoc = dauHienTai(cu)

    // Giữ nơi nhận thì giữ nguyên CHỮ đang in; chọn nơi khác thì lấy tên trong danh mục.
    if (!input.recipient_id && cu.recipient_id) throw BadRequest('Chọn nơi nhận')
    let noi = truoc.noi
    if (input.recipient_id && input.recipient_id !== cu.recipient_id) {
      const n = await noiNhanRepo.findById(input.recipient_id)
      if (!n) throw BadRequest('Nơi nhận không còn trong danh mục — chọn lại')
      noi = n.name
    }
    const sau: DauXuat = {
      recipient_id: input.recipient_id,
      noi,
      nguoi_lay: input.nguoi_lay.trim(),
      note: ghepGhiChu(input.note, truoc.dau),
    }
    const doi = doiThongTinXuat(truoc, sau)
    if (doi.length === 0) throw BadRequest('Chưa đổi thông tin nào')
    const tomTat = tomTatThongTin(doi)

    await suaPhieuRepo.doiDau(docId, {
      recipient_id: sau.recipient_id,
      counterparty: ghepBenNhan(sau.noi, sau.nguoi_lay),
      note: sau.note,
    })
    await suaPhieuRepo.ghiLichSu({
      doc_id: docId,
      edited_by: user.id,
      reason: input.reason?.trim() || null,
      changes: { loai: 'thong-tin', doi },
      summary: tomTat,
    })
    return { tom_tat: tomTat }
  },

  /** Đầu phiếu xuất cho hộp Sửa thông tin (trang phiếu điền sẵn). */
  async dauXuat(docId: string) {
    const d = await suaPhieuRepo.dauXuat(docId)
    if (!d) return null
    const h = dauHienTai(d)
    return { recipient_id: h.recipient_id, noi: h.noi, nguoi_lay: h.nguoi_lay, ghi_chu: h.ghi_chu, dau: h.dau } // prettier-ignore
  },

  /** Lịch sử sửa — đọc hỏng thì trả rỗng, không làm hỏng trang phiếu. */
  async lichSu(docId: string): Promise<LichSuSua[]> {
    try {
      return await suaPhieuRepo.lichSu(docId)
    } catch (e) {
      console.error('[suaPhieu.lichSu]', e)
      return []
    }
  },
}
