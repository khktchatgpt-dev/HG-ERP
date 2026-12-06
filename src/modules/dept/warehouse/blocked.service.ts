import { BadRequest, Conflict, Forbidden } from '@/server/http'
import type { User } from '@/modules/core/users/users.repo'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import {
  binsRepo,
  docsRepo,
  insertMovements,
  stockByBin,
  warehousesRepo,
  type StockStatus,
} from './stock.repo'
import { blockedLots, goPhieuVuaGhi, type BlockedLot } from './blocked.repo'
import { poTrackingRepo } from '@/modules/dept/supply/po-tracking.repo'
import { supplyRepo } from '@/modules/dept/supply/supply.repo'
import { khuChoCuaVatTu } from '@/modules/dept/supply/khu-cho.repo'
import { chiaMoKhoa, refDongDon } from '@/lib/po-khu-cho'
import { syncShipmentsFromReceipts } from '@/modules/dept/supply/po-shipments.sync'
import {
  phieuCuaSuCo,
  suCoCuaLo,
  viecKhoTheoQuyet,
  type ViecKho,
} from '@/lib/kho-lech-nhan'

/** Một lô ở khu chờ + chuyện của nó bên Cung ứng (màn Hàng chờ xử lý). */
export type LoCho = BlockedLot & {
  tuoi: number | null
  issue: {
    id: string
    status: 'mo' | 'da_xu_ly'
    resolution: string | null
    resolved_by_name: string | null
    resolved_at: string | null
    description: string
  } | null
  /** Kho phải làm gì theo quyết định (null = chưa quyết / không có sự cố). */
  viec_kho: ViecKho | null
}

/**
 * HÀNG MẮC (Đợt 3 §2.3) — và ĐƯỜNG GHI ĐẦU TIÊN cho C2/C3.
 *
 * Trước file này, hai mã chuyển trạng thái của bộ 0197 không có nơi nào ghi
 * vào: bảng khai chúng, lib khai luật của chúng, nhưng không hành động nào
 * sinh ra dòng mang mã đó. Sổ §2.3 nói đúng — màn này là chỗ chúng ra đời.
 *
 * ĐỔI TRẠNG THÁI = MỘT CẶP DÒNG SỔ (0194): out khỏi trạng thái cũ + in vào
 * trạng thái mới, CÙNG kệ, nối bằng `transfer_group`. Không cột nào bị UPDATE
 * tại chỗ — sổ chỉ cộng thêm, không sửa lùi.
 */

/** Tuổi tính bằng ngày — cột làm nên lý do tồn tại của màn này. */
export function tuoiNgay(blockedAt: string | null, now = new Date()): number | null {
  if (!blockedAt) return null
  const ms = now.getTime() - new Date(blockedAt).getTime()
  return Math.floor(ms / 86_400_000)
}

/**
 * Mức gấp theo tuổi (sổ §2.3): quá 3 ngày `warn`, quá 7 ngày `stop`.
 *
 * Hàng mắc không ai nhắc thì nằm hết tháng — đó là toàn bộ lý do có cột tuổi,
 * nên nó phải đổi màu chứ không chỉ hiện số.
 */
export function mucGap(tuoi: number | null): 'neutral' | 'warn' | 'stop' {
  if (tuoi == null) return 'neutral'
  if (tuoi > 7) return 'stop'
  if (tuoi > 3) return 'warn'
  return 'neutral'
}

async function assertWrite(user: User): Promise<void> {
  await assertAction(user, 'warehouse.stock.write')
}

/** Lượng đang có ở đúng Ô (mã × kệ × trạng thái) — không tin client. */
async function qtyAt(
  materialId: string,
  binId: string | null,
  status: StockStatus,
): Promise<number> {
  const rows = await stockByBin({ material_ids: [materialId] })
  const hit = rows.find(
    (r) => (r.bin_id ?? null) === (binId ?? null) && r.stock_status === status,
  )
  return hit?.qty ?? 0
}

/**
 * GHI RỒI KIỂM LẠI (06/12/2026): kiểm "ô còn đủ" rồi mới ghi là hai lượt đọc–ghi
 * rời nhau — hai người cùng mở khoá một lô 5 cái thì cả hai qua cửa kiểm, rổ khoá
 * thành −5 và tồn dùng được thừa 5 (đo thật trên PO-2026-0319). Chưa có khoá DB
 * (cần migration), nên sau khi ghi đọc lại rổ nguồn: âm thì gỡ phiếu mình vừa
 * ghi và báo 409. Mọi thứ tự chen nhau đều để rổ không âm — tệ nhất cả hai lượt
 * cùng bị gỡ, người dùng tải lại bấm lần nữa.
 */
async function giuKhongAm(
  doc: { id: string; code: string },
  materialId: string,
  binId: string | null,
  status: StockStatus,
): Promise<void> {
  const con = await qtyAt(materialId, binId, status)
  if (con >= -1e-6) return
  await goPhieuVuaGhi(doc.id)
  throw Conflict(
    'Người khác vừa xử lý cùng lô này — lượt của bạn chưa ghi. Tải lại màn để xem lượng còn.',
    'STATUS_RACE',
  )
}

export const blockedService = {
  async list(user: User): Promise<BlockedLot[]> {
    await assertAction(user, 'warehouse.material.view')
    return blockedLots()
  },

  /**
   * HÀNG CHỜ XỬ LÝ (B2/B3, 06/12/2026): lô khoá + sự cố đi kèm (nếu có) + việc
   * Kho phải làm theo quyết định của Cung ứng. Ghép bằng `suCoCuaLo` (lib, có test).
   */
  async listVoiQuyet(user: User): Promise<LoCho[]> {
    await assertAction(user, 'warehouse.material.view')
    const lots = await blockedLots()
    /*
      Lô MÃ NGOÀI ĐƠN không có dòng đơn nên không có po_id — nối với đơn qua sự cố
      ngoài đơn: cùng mã phiếu ở đầu câu + câu nêu mã vật tư. Thiếu bước này lô
      rơi vào "Không gắn sự cố" dù Cung ứng đã quyết (bắt khi thử 06/12/2026).
    */
    if (lots.some((l) => !l.po_id && l.doc_code)) {
      const ngoai = await poTrackingRepo.ngoaiDonIssues()
      for (const l of lots) {
        if (l.po_id || !l.doc_code) continue
        const i = ngoai.find(
          (x) =>
            phieuCuaSuCo(x.description) === l.doc_code &&
            !!l.material_code &&
            x.description.includes(` ${l.material_code} `),
        )
        if (i) {
          l.po_id = i.po_id
          l.po_code = l.po_code ?? i.po_code
          l.supplier_name = l.supplier_name ?? i.supplier_name
        }
      }
    }
    const poIds = [...new Set(lots.map((l) => l.po_id).filter((x): x is string => !!x))]
    const issues = await poTrackingRepo.issuesOfPos(poIds)
    return lots.map((l) => {
      const su = suCoCuaLo(l, issues)
      return {
        ...l,
        tuoi: tuoiNgay(l.blocked_at),
        issue: su
          ? {
              id: su.id,
              status: su.status,
              resolution: su.resolution,
              resolved_by_name: su.resolved_by_name,
              resolved_at: su.resolved_at,
              description: su.description,
            }
          : null,
        viec_kho: su?.status === 'da_xu_ly' ? viecKhoTheoQuyet(su.resolution) : null,
      }
    })
  },

  /**
   * ĐỔI TRẠNG THÁI của một lượng — C2 (mở khoá) hoặc C3 (khoá lại).
   *
   * Lý do BẮT BUỘC cho cả hai chiều, không chỉ chiều khoá. Mở khoá là nói
   * "tôi đã kiểm lại và hàng này dùng được" — câu đó phải có người ký tên,
   * nếu không thì trạng thái khoá chỉ là một nút ai bấm cũng được.
   */
  async changeStatus(
    user: User,
    input: {
      material_id: string
      bin_id: string | null
      qty: number
      from: StockStatus
      to: StockStatus
      reason: string
      /**
       * Kệ đến (06/12/2026): mở khoá mà để nguyên ở "Kệ hàng khoá" thì hàng dùng
       * được vẫn nằm lẫn hàng hỏng — Kho chọn kệ cất ngay trong lượt mở khoá.
       */
      to_bin_id?: string | null
    },
  ): Promise<{ id: string; code: string }> {
    await assertWrite(user)
    if (input.from === input.to) {
      throw BadRequest('Trạng thái đi và đến trùng nhau — không có gì để chuyển')
    }
    if (input.qty <= 0) throw BadRequest('Lượng chuyển phải lớn hơn 0')
    if (!input.reason.trim()) {
      throw BadRequest('Đổi trạng thái phải kèm lý do — nó đi theo lô suốt đời nó')
    }

    const have = await qtyAt(input.material_id, input.bin_id, input.from)
    if (input.qty > have + 1e-6) {
      throw Conflict(
        `Ô đó chỉ có ${have} ở trạng thái "${input.from}" — không chuyển được ${input.qty}`,
        'STATUS_SHORT',
      )
    }

    /*
     * MÃ LÝ DO suy từ CHIỀU chuyển, không nhận từ client: chỉ có hai chiều
     * có nghĩa nghiệp vụ, và để client chọn mã là mở đường cho một dòng
     * "mở khoá" mang mã "khoá hàng".
     */
    const reasonCode = input.to === 'blocked' ? 'C3' : 'C2'

    let binDen = input.bin_id
    if (input.to_bin_id && input.to_bin_id !== input.bin_id) {
      const ke = await binsRepo.findById(input.to_bin_id)
      if (!ke || !ke.is_active) throw BadRequest('Kệ đến không còn dùng — chọn kệ khác')
      if (input.to === 'ok' && (ke.kind === 'blocked' || ke.kind === 'scrap')) {
        throw BadRequest(
          `Hàng mở khoá không cất vào ${ke.code} (kệ khoá / huỷ) — chọn kệ thường hoặc khu tiếp nhận`,
        )
      }
      binDen = ke.id
    }

    const [code, warehouseId] = await Promise.all([
      docsRepo.nextCode('DCK'),
      warehousesRepo.mainId(),
    ])
    const doc = await docsRepo.insert({
      code,
      kind: 'transfer',
      reason: `${input.to === 'blocked' ? 'Khoá hàng' : 'Mở khoá'}: ${input.reason.trim()}`,
      created_by: user.id,
    })

    const group = crypto.randomUUID()
    const common = {
      material_id: input.material_id,
      qty: input.qty,
      ref_type: 'transfer' as const,
      reason_code: reasonCode,
      transfer_group: group,
      note: input.reason.trim(),
      created_by: user.id,
      doc_id: doc.id,
      warehouse_id: warehouseId,
      bin_id: input.bin_id,
    }
    /*
     * MỞ KHOÁ mang dòng đơn (06/12/2026): hàng ở khu chờ KHÔNG tính là đã về
     * (lib/po-khu-cho). Cặp dòng sổ mở khoá ghi dòng đơn đang có hàng chờ ở
     * ref_no (không ở po_line_id — xem lib) thì phần dùng được mới cộng vào đã về;
     * chia theo dòng, cũ trước.
     */
    const phan =
      input.from === 'blocked'
        ? chiaMoKhoa(await khuChoCuaVatTu(input.material_id), input.qty)
        : [{ po_line_id: null, qty: input.qty }]
    await insertMovements(
      phan.flatMap((ph) => [
        { ...common, qty: ph.qty, ref_no: ph.po_line_id ? refDongDon(ph.po_line_id) : null, direction: 'out' as const, stock_status: input.from },
        { ...common, qty: ph.qty, ref_no: ph.po_line_id ? refDongDon(ph.po_line_id) : null, direction: 'in' as const, stock_status: input.to, bin_id: binDen },
      ]),
    )
    await giuKhongAm(doc, input.material_id, input.bin_id, input.from)
    // Phần mở khoá giờ là ĐÃ VỀ → đơn có thể vừa về đủ. Lỗi ở đây không làm
    // hỏng lượt ghi sổ đã thành (giống ghi nhận sự cố khi nhập).
    const dong = [...new Set(phan.map((p) => p.po_line_id).filter((x): x is string => !!x))]
    if (dong.length > 0) {
      try {
        for (const poId of await supplyRepo.poIdsOfLines(dong)) {
          await supplyRepo.refreshStatusFromReceipts(poId)
          await syncShipmentsFromReceipts(poId)
        }
      } catch (e) {
        console.error('[changeStatus] cập nhật trạng thái đơn sau mở khoá', e)
      }
    }
    return { id: doc.id, code: doc.code }
  },

  /**
   * XUẤT HUỶ hàng mắc — X4.
   *
   * QUYỀN THAY CHO VÒNG DUYỆT, và đây là một NỢ chứ không phải thiết kế:
   * `canDuyet('X4')` là true trong bộ mã, nhưng đường duyệt cho phiếu xuất
   * chưa có (chỉ kiểm kê mới có, từ 0157). Tạm siết bằng vai — chỉ admin và
   * quản lý huỷ được — để việc mất tài sản không nằm trong tay một cú bấm
   * của bất kỳ ai có quyền ghi kho. Nối vào vòng duyệt thật là việc còn lại,
   * ghi ở sổ §2.1 bước 2b.
   */
  async scrap(
    user: User,
    input: { material_id: string; bin_id: string | null; qty: number; reason: string },
  ): Promise<{ id: string; code: string }> {
    await assertWrite(user)
    if (user.role !== 'admin' && user.role !== 'manager') {
      throw Forbidden(
        'Chỉ quản lý kho hoặc quản trị viên xuất huỷ được — huỷ là mất tài sản, không lùi lại được',
      )
    }
    if (input.qty <= 0) throw BadRequest('Lượng huỷ phải lớn hơn 0')
    if (!input.reason.trim()) throw BadRequest('Xuất huỷ bắt buộc ghi rõ nguyên nhân')

    const have = await qtyAt(input.material_id, input.bin_id, 'blocked')
    if (input.qty > have + 1e-6) {
      throw Conflict(`Ô đó chỉ còn ${have} đang khoá — không huỷ được ${input.qty}`)
    }

    const [code, warehouseId] = await Promise.all([
      docsRepo.nextCode('PXK'),
      warehousesRepo.mainId(),
    ])
    const doc = await docsRepo.insert({
      code,
      kind: 'issue',
      reason: `Xuất huỷ hàng mắc: ${input.reason.trim()}`,
      created_by: user.id,
    })
    await insertMovements([
      {
        material_id: input.material_id,
        direction: 'out' as const,
        qty: input.qty,
        ref_type: 'adjust',
        reason_code: 'X4',
        // Huỷ lượng ĐANG KHOÁ, nên dòng ra phải mang đúng trạng thái đó —
        // ghi 'ok' là rút từ một rổ không có hàng và làm rổ khoá âm vĩnh viễn.
        stock_status: 'blocked' as const,
        bin_id: input.bin_id,
        note: input.reason.trim(),
        created_by: user.id,
        doc_id: doc.id,
        warehouse_id: warehouseId,
      },
    ])
    await giuKhongAm(doc, input.material_id, input.bin_id, 'blocked')
    return { id: doc.id, code: doc.code }
  },

  /**
   * KHOÁ LẠI (C3) — hàng đang dùng được về khu chờ, dời sang kệ hàng khoá để
   * không nằm lẫn hàng tốt (đối xứng với Mở khoá chọn kệ cất). Lô khoá lại
   * không gắn sự cố — hiện ở Hàng chờ, tab "Không gắn sự cố", Kho tự quyết.
   */
  async khoaLai(
    user: User,
    input: { material_id: string; bin_id?: string | null; qty: number; reason: string },
  ): Promise<{ id: string; code: string }> {
    const ke = await binsRepo.byKind(await warehousesRepo.mainId(), 'blocked')
    return blockedService.changeStatus(user, {
      material_id: input.material_id,
      bin_id: input.bin_id ?? null,
      qty: input.qty,
      from: 'ok',
      to: 'blocked',
      reason: input.reason,
      to_bin_id: ke?.id ?? null,
    })
  },

  /**
   * TRẢ NCC TỪ KHU CHỜ (B2/B3, 06/12/2026) — Kho làm theo quyết định của Cung ứng
   * trên sự cố ("Trả NCC" / "NCC đổi hàng"). Rút từ rổ KHOÁ, đúng kệ lô đang nằm.
   *
   * Lô gắn dòng đơn: dòng ra mang `po_line_id` + `ref_type 'po'` (quy ước "out +
   * po_line_id = trả NCC"): view trừ nó, và khu chờ của dòng (lib/po-khu-cho) cũng
   * trừ — hàng khu chờ vốn chưa tính là đã về nên số đã về KHÔNG đổi, dòng vẫn chờ
   * NCC giao bù / đổi. Mã ngoài đơn thì không có dòng đơn.
   *
   * Không siết vai như xuất huỷ: hàng về tay NCC chứ không mất, và Cung ứng đã
   * quyết trên đơn (`issue_id` bắt buộc, phải là sự cố đã xử lý của đúng đơn).
   */
  async traNcc(
    user: User,
    input: {
      material_id: string
      bin_id: string | null
      qty: number
      issue_id: string
      reason: string
    },
  ): Promise<{ id: string; code: string }> {
    await assertWrite(user)
    if (input.qty <= 0) throw BadRequest('Lượng trả phải lớn hơn 0')
    const issue = await poTrackingRepo.findIssueFull(input.issue_id)
    if (!issue) throw BadRequest('Không thấy sự cố của lô này — tải lại màn')
    if (issue.status !== 'da_xu_ly')
      throw Conflict('Cung ứng chưa quyết sự cố này — chưa trả NCC được', 'NOT_DECIDED')
    if (viecKhoTheoQuyet(issue.resolution) !== 'xuat_tra')
      throw Conflict(
        `Cung ứng quyết "${issue.resolution}" — không phải trả NCC`,
        'NOT_RETURN',
      )
    const have = await qtyAt(input.material_id, input.bin_id, 'blocked')
    if (input.qty > have + 1e-6)
      throw Conflict(
        `Khu chờ chỉ còn ${have} — không trả được ${input.qty}`,
        'STATUS_SHORT',
      )
    const po = await supplyRepo.poStatus(issue.po_id)
    const [code, warehouseId] = await Promise.all([
      docsRepo.nextCode('PXK'),
      warehousesRepo.mainId(),
    ])
    const doc = await docsRepo.insert({
      code,
      kind: 'issue',
      reason: `Trả hàng NCC — ${po?.code ?? 'đơn'}: ${input.reason.trim() || issue.resolution}`,
      created_by: user.id,
    })
    await insertMovements([
      {
        material_id: input.material_id,
        direction: 'out' as const,
        qty: input.qty,
        ref_type: issue.po_line_id ? 'po' : 'adjust',
        reason_code: 'X3',
        stock_status: 'blocked' as const,
        bin_id: input.bin_id,
        po_line_id: issue.po_line_id,
        note: input.reason.trim() || issue.resolution,
        created_by: user.id,
        doc_id: doc.id,
        warehouse_id: warehouseId,
      },
    ])
    await giuKhongAm(doc, input.material_id, input.bin_id, 'blocked')
    if (issue.po_line_id) await supplyRepo.refreshStatusFromReceipts(issue.po_id)
    return { id: doc.id, code: doc.code }
  },
}
