import { assertAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import { supplyRepo } from '@/modules/dept/supply/supply.repo'
import { syncShipmentsFromReceipts } from '@/modules/dept/supply/po-shipments.sync'
import { BadRequest, Conflict, NotFound } from '@/server/http'
import { phanBot, soSanhSua } from '@/lib/kho-sua-phieu'
import { gopMa } from '@/lib/phieu-nhap-cho'
import { isoToVn as dmy } from '@/lib/date-vn'
import { docsRepo, onHandMany, stockByBin } from './stock.repo'
import { suaPhieuRepo, type LichSuSua } from './sua-phieu.repo'
import { deNghiRepo } from './de-nghi.repo'
import { capNhatTheoSoKho } from './de-nghi.so-kho'

const lam6 = (n: number) => Math.round(n * 1e6) / 1e6

/**
 * SỬA SỐ LƯỢNG PHIẾU NHẬP TẠI CHỖ (09/12/2026, chủ dự án duyệt đề xuất): đổi số
 * NGAY trên dòng sổ của phiếu — không sinh phiếu đảo / điều chỉnh. Tồn, "đã về" của
 * đơn mua, giá trị phiếu tự tính lại vì đều cộng từ dòng sổ. Số gốc chỉ còn ở lịch
 * sử sửa (0317), nên MỌI lượt lưu ghi một dòng lịch sử.
 *
 * Chặn: phiếu đã đảo / là phiếu đảo / chưa ghi sổ; phiếu thuộc kỳ đã chốt (trigger
 * 0300 chỉ canh `warehouse_docs`, sửa dòng sổ đi vòng qua nó nên kiểm ở đây); bớt
 * nhiều hơn tồn còn (hàng đã xuất dùng); dòng có QC loại; mọi dòng về 0 (→ Đảo).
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
    if (doc.kind !== 'receipt') throw BadRequest('Chỉ sửa số lượng tại chỗ cho phiếu nhập') // prettier-ignore
    if (doc.status !== 'posted')
      throw BadRequest('Phiếu chưa ghi sổ — không có gì để sửa')
    if (doc.reversal_of_doc_id) throw BadRequest('Đây là phiếu đảo — không sửa được')
    const dao = await docsRepo.findReversalOf(docId)
    if (dao) throw BadRequest(`Phiếu đã được đảo bởi ${dao.code} — sửa trên phiếu đang hiệu lực`) // prettier-ignore

    const khoa = await suaPhieuRepo.ngayKhoa()
    if (khoa && doc.doc_date && doc.doc_date <= khoa)
      throw Conflict(
        `Phiếu ngày ${dmy(doc.doc_date)} thuộc kỳ kho đã chốt đến ${dmy(khoa)} — nhờ Kế toán trưởng mở lại kỳ, hoặc dùng Điều chỉnh chênh lệch (phiếu mới mang ngày hôm nay).`,
        'KHO_KHOA',
      )

    const dong = (await suaPhieuRepo.dongPhieu(docId)).filter((d) => d.direction === 'in')
    const theoId = new Map(dong.map((d) => [d.id, d]))
    const go: Record<string, string> = {}
    for (const l of input.lines) {
      if (!theoId.has(l.id)) throw BadRequest('Dòng không thuộc phiếu này')
      go[l.id] = String(l.qty)
    }
    const { doi, chan, tomTat } = soSanhSua(dong, go)
    if (chan) throw BadRequest(chan)

    // Bớt = hàng ra khỏi tồn — tồn phải còn đủ (giống điều kiện Đảo phiếu).
    const bot = phanBot(
      doi.map((d) => ({ ...d, material_id: theoId.get(d.id)!.material_id })),
    )
    if (bot.size > 0) {
      const onHand = await onHandMany([...bot.keys()])
      const thieu = [...bot].filter(([m, q]) => q > (onHand.get(m) ?? 0) + 1e-9)
      if (thieu.length > 0) {
        const ten = (m: string) => dong.find((d) => d.material_id === m)?.code ?? m
        throw Conflict(
          `Hàng đã xuất dùng, không bớt được: ${thieu.map(([m, q]) => `${ten(m)} cần bớt ${q}, tồn còn ${onHand.get(m) ?? 0}`).join('; ')}. Thu hồi hoặc sửa phiếu xuất trước.`,
          'SUA_PHIEU_THIEU_TON',
        )
      }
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
