import { z } from 'zod'
import { LY_DO_TOI_THIEU, lyDoNgungLoi } from '@/lib/ngung-dung-ma'
import { GOP_TOI_DA } from '@/lib/gop-ma'
/*
  HAI BỘ MÃ LÝ DO ĐANG CÙNG TỒN TẠI (16/09/2026) — đợt Kho 15/09 và đợt dựng
  lại khu Kho làm song song, mỗi bên một bộ: `ly-do-xuat` (danh sách trong mã
  nguồn, chỉ cho XUẤT, mã nằm trên PHIẾU) và `kho-ma-ly-do` (bảng
  `warehouse_reason_codes` có FK, cho cả nhập/xuất/chuyển, mã nằm trên DÒNG
  SỔ). Giữ cả hai để không bên nào mất luật đã viết; CHỐT GỘP VỀ MỘT là việc
  nghiệp vụ còn treo, không phải việc của lần merge này.
*/
import { doiUngBatBuoc, laMaLyDo, timMaLyDo } from '@/lib/kho-ma-ly-do'
import { laMaLyDoXuat, thieuDienGiai } from '@/lib/ly-do-xuat'
import { PO_TEMPLATES } from '@/lib/po-template'
import { kiemNgayChungTu } from '@/lib/ngay-chung-tu-nhap'
import { todayVn } from '@/lib/date-vn'
import { LECH_LOAI, NGOAI_DON_LOAI } from '@/lib/kho-lech-nhan'

export const materialCreateSchema = z.object({
  // Bỏ trống → server tự cấp `XX-0000` nối tiếp theo nhóm. Gõ tay mã là một hạng
  // lỗi không cần tồn tại; Kho vẫn khai được tay khi cần bám mã cũ.
  code: z.string().trim().max(60).optional().nullable(),
  name: z.string().trim().min(1).max(200),
  unit: z.string().trim().min(1).max(30).default('cái'),
  // Mã vạch sẵn có của NCC (0078) — quét khớp cả code lẫn barcode, không in tem.
  barcode: z.string().trim().max(64).optional().nullable(),
  // Quy cách (0056) — kích thước/thông số, tự điền vào dòng đơn khi chọn vật tư.
  spec: z.string().trim().max(200).optional().nullable(),
  // Giá đv kép (0053): giá theo 'kg'/'m²'… thay vì ĐVT mua; unit2_factor là hệ số quy đổi tham khảo.
  price_unit: z.string().trim().max(30).optional().nullable(),
  unit2_factor: z.coerce.number().positive().optional().nullable(),
  group_name: z.string().trim().max(100).optional().nullable(),
  // Nhóm phụ (0111) — tầng phân loại thứ hai, 106 nhóm của sổ Cung ứng.
  sub_group: z.string().trim().max(100).optional().nullable(),
  // KHÔNG `.default(0)`: zod luôn sinh ra khoá đó, và chốt chặn chủ quyền
  // sẽ tưởng Cung ứng đang cố ghi một trường của Kho ở MỌI lần khai vật tư.
  // Bỏ trống thì DB tự lấy default 0 như cũ.
  min_stock: z.coerce.number().min(0).optional(),
  // Bù tồn (0043, nghiệp vụ ①): trần tồn + ngưỡng/lô đặt lại — Kho quản.
  max_stock: z.coerce.number().min(0).optional().nullable(),
  // Dung sai nhận vượt % (0156) — trần 20 khớp check constraint DB.
  over_tolerance_pct: z.coerce.number().min(0).max(20).optional(),
  reorder_point: z.coerce.number().min(0).optional().nullable(),
  reorder_qty: z.coerce.number().min(0).optional().nullable(),
  shelf_location: z.string().trim().max(60).optional().nullable(),
  // Tự-điền lên đơn (0055): VAT mặc định, NCC ưu tiên, giá mua gần nhất (gợi ý).
  vat_rate: z.coerce.number().min(0).max(100).optional().nullable(),
  default_supplier_id: z.string().uuid().optional().nullable(),
  last_purchase_price: z.coerce.number().min(0).optional().nullable(),
  // Mẫu đơn đặt hàng mặc định của vật tư (0106) — quyết định bộ cột khi soạn đơn.
  po_template: z.enum(PO_TEMPLATES).optional().nullable(),
  // Nhôm: kg/m và chiều dài cây mặc định — mẫu đơn nhôm tự tính tổng kg từ đây.
  kg_per_m: z.coerce.number().min(0).optional().nullable(),
  kg_per_unit: z.coerce.number().min(0).optional().nullable(),
  default_bar_length_m: z.coerce.number().min(0).optional().nullable(),
  // Đóng gói mua (0124): 1 pack_unit = pack_size ĐVT gốc (vd 1 bì = 500 con) —
  // form đặt gợi ý SL tròn bao. Vật liệu/màu: cột "Vật liệu" của đơn phụ kiện.
  pack_size: z.coerce.number().positive().optional().nullable(),
  pack_unit: z.string().trim().max(30).optional().nullable(),
  material_grade: z.string().trim().max(100).optional().nullable(),
  // Thông số theo nhóm (0137): bao bì (cách mở + SP/thùng) và kim loại (màu/
  // bề mặt) — trước chỉ nhớ được từ lần đặt gần nhất, vật tư mới thì gõ tay.
  open_style: z.string().trim().max(20).optional().nullable(),
  pcs_per_ctn: z.coerce.number().positive().optional().nullable(),
  finish: z.string().trim().max(100).optional().nullable(),
  // m³/SP (mẫu gỗ) + Bảo hành (mẫu MRO) — 0178, chảy về từ hộp xác nhận đơn.
  m3_per_unit: z.coerce.number().min(0).optional().nullable(),
  warranty_text: z.string().trim().max(100).optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
  /**
   * Cờ "CHỜ KHO RÀ" (0136) — form khai nhanh trong đơn đặt gửi true: người khai
   * đang vội soạn đơn, Kho rà lại sau (đối chiếu trùng, bổ sung barem/kệ). Form
   * danh mục không gửi → mặc định false. PATCH {needs_review:false} = đã rà.
   */
  needs_review: z.coerce.boolean().optional(),
  /**
   * KEY các trường khai vội cần Kho rà (0138) — form khai nhanh tự chấm bằng
   * `quickReviewFields`. Chỉ có nghĩa đi kèm needs_review=true; service tự xoá
   * khi Kho bấm "Đã rà xong".
   */
  needs_review_fields: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
})

/**
 * Cập nhật danh mục từ HỘP XÁC NHẬN sau khi lưu đơn đặt (13/08/2026) — chỉ các
 * trường mô tả; server kiểm fill-empty-only lần nữa lúc ghi.
 */
export const materialEnrichSchema = z.object({
  items: z
    .array(
      z.object({
        material_id: z.string().uuid(),
        set: z.object({
          spec: z.string().trim().max(200).optional(),
          material_grade: z.string().trim().max(100).optional(),
          finish: z.string().trim().max(100).optional(),
          open_style: z.string().trim().max(20).optional(),
          pcs_per_ctn: z.coerce.number().positive().optional(),
          // Barem + đóng gói (29/08) — cùng luật fill-empty với nhóm trên.
          kg_per_m: z.coerce.number().positive().max(1e4).optional(),
          kg_per_unit: z.coerce.number().positive().max(1e6).optional(),
          pack_size: z.coerce.number().positive().max(1e9).optional(),
          pack_unit: z.string().trim().max(50).optional(),
          m3_per_unit: z.coerce.number().positive().max(1e4).optional(),
          warranty_text: z.string().trim().max(100).optional(),
          /**
           * Nhận CẢ trong `set` — màn soạn đơn cũ (`/planning/pos/new`) đổ
           * phẳng mọi trường của đề xuất vào đây; không khai thì zod lọc mất
           * giá và đơn từ màn đó không bao giờ cập nhật được giá nữa (đường tự
           * ghi ở bước gửi NCC đã tắt 29/08). Service bóc nó ra xử lý theo luật
           * ĐÈ, không lẫn với nhóm fill-empty.
           */
          last_purchase_price: z.coerce.number().positive().max(1e12).optional(),
        }),
        /**
         * GIÁ MUA GẦN NHẤT — chỗ khai TƯỜNG MINH, luật khác hẳn `set`: ĐÈ giá
         * trị đang có. Để lẫn trong `set` thì service không phân biệt được cái
         * nào fill-empty cái nào đè, và "giá gần nhất" sẽ đứng yên ở lần mua đầu.
         */
        price: z.coerce.number().positive().max(1e12).optional(),
      }),
    )
    .min(1)
    .max(100),
  /** Mã đơn vừa lưu — chỉ để ghi vào sổ vết (0177), không ảnh hưởng phần ghi. */
  po_code: z.string().trim().max(50).optional(),
})

/** Dò tên gần giống lúc khai vật tư (0124) — cùng phạm vi nhóm với chặn cứng. */
/** Phiếu ĐẢO (0161/K1) — lý do bắt buộc, ghi thẳng vào reason phiếu đảo. */
/** Sửa thông tin phiếu nhập đã ghi sổ (B, 02/10/2026) — trường không ảnh hưởng tồn. */
export const docInfoSchema = z.object({
  supplier_doc_no: z.string().trim().max(60).nullable().optional(),
  counterparty: z.string().trim().max(200).nullable().optional(),
  note: z.string().trim().max(2000).nullable().optional(),
  reason: z.string().trim().min(3, 'Ghi lý do sửa').max(500),
})
export type DocInfoInput = z.infer<typeof docInfoSchema>

/** Điều chỉnh chênh lệch phiếu nhập (C) — số ĐÚNG của từng dòng đơn muốn đổi. */
export const docAdjustSchema = z.object({
  lines: z
    .array(
      z.object({
        po_line_id: z.uuid(),
        qty: z.number().finite().nonnegative(),
      }),
    )
    .min(1, 'Chưa đổi số dòng nào')
    .max(500),
  reason: z.string().trim().min(3, 'Ghi lý do điều chỉnh').max(500),
})
export type DocAdjustInput = z.infer<typeof docAdjustSchema>

/** Như trên nhưng cho phiếu nhập NGOÀI ĐƠN — khoá dòng theo vật tư (04/12/2026). */
export const docAdjustNgoaiSchema = z.object({
  lines: z
    .array(
      z.object({
        material_id: z.uuid(),
        qty: z.number().finite().nonnegative(),
      }),
    )
    .min(1, 'Chưa đổi số dòng nào')
    .max(500),
  reason: z.string().trim().min(3, 'Ghi lý do điều chỉnh').max(500),
})
export type DocAdjustNgoaiInput = z.infer<typeof docAdjustNgoaiSchema>

/** Sửa số lượng phiếu nhập tại chỗ (09/12/2026): số đúng của từng dòng sổ, 0 = bỏ dòng. */
export const docSuaSoLuongSchema = z.object({
  lines: z
    .array(z.object({ id: z.string().uuid(), qty: z.number().min(0).max(1e12) }))
    .min(1, 'Chưa đổi số dòng nào')
    .max(2000),
  reason: z.string().trim().max(500).nullish(),
})

/** Sửa thông tin phiếu xuất tại chỗ (12/12/2026): nơi nhận · người lấy · ghi chú. */
export const docThongTinXuatSchema = z.object({
  recipient_id: z.string().uuid().nullable(),
  nguoi_lay: z.string().trim().max(120),
  note: z.string().trim().max(500),
  reason: z.string().trim().max(500).nullish(),
})

export const docReverseSchema = z.object({
  reason: z.string().trim().min(1, 'Đảo phiếu phải kèm lý do').max(500),
})

/** Duyệt / từ chối biên bản kiểm kê (0157) — từ chối bắt lý do. */
export const stocktakeDecideSchema = z
  .object({
    decision: z.enum(['approve', 'reject']),
    reason: z.string().trim().max(1000).optional(),
  })
  .refine((d) => d.decision !== 'reject' || (d.reason && d.reason.length > 0), {
    message: 'Từ chối biên bản phải kèm lý do',
    path: ['reason'],
  })

/** Đặt dung sai nhận vượt cho CẢ NHÓM (0156) — bulk từ màn danh mục. */
export const materialToleranceBulkSchema = z.object({
  group_name: z.string().trim().min(1).max(100),
  pct: z.coerce.number().min(0).max(20),
})

/**
 * ĐỔI NHÓM HÀNG LOẠT (03/09/2026). Chuỗi rỗng sau trim coi như "không gửi"
 * (giữ nguyên); `null` ở sub_group nghĩa là XOÁ nhóm phụ. Phải có ít nhất một
 * thứ để đổi — một update không đổi gì vẫn đẻ vết, chặn ở biên.
 */
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? undefined : v))
    .optional()

export const materialRegroupSchema = z
  .object({
    ids: z.array(z.string().uuid()).min(1).max(500),
    group_name: optText(100),
    sub_group: optText(100).nullable(),
  })
  .refine((v) => v.group_name !== undefined || v.sub_group !== undefined, {
    message: 'Chưa chọn đổi nhóm hay nhóm phụ',
  })

export const materialSimilarQuerySchema = z.object({
  name: z.string().trim().min(3).max(200),
  group_name: z.string().trim().max(100).optional(),
})

/*
 * BẪY ZOD 4: `.partial()` KHÔNG gỡ `.default()`.
 *
 * Trường có default vẫn tự hiện ra trong kết quả parse dù client không gửi —
 * với POST thì đúng, với PATCH thì đó là GHI ĐÈ IM LẶNG. Đo được (08/09/2026):
 * `materialUpdateSchema.parse({ name: 'Thép vuông 16x16x0.8' })` trả về
 * `{ name, unit: 'cái', min_stock: 0 }` — hai khoá không ai gõ.
 *
 * Hậu quả thật:
 *  · `min_stock` không nằm trong PURCHASING_EDITABLE_FIELDS nên mọi lượt sửa
 *    vật tư của Cung ứng đều bị chặn: "Trường thuộc quản lý của Kho… min_stock".
 *  · Nguy hơn: người có quyền Kho KHÔNG bị chặn — mỗi lượt PATCH thiếu hai ô
 *    này là `min_stock` về 0 và `unit` về 'cái', không báo gì.
 *
 * Nên khai lại hai trường ở dạng optional thuần. Đừng gỡ default ở schema tạo:
 * ở đó default là đúng ý.
 */
export const materialUpdateSchema = materialCreateSchema.partial().extend({
  is_active: z.boolean().optional(),
  unit: z.string().trim().min(1).max(30).optional(),
  min_stock: z.coerce.number().min(0).optional(),
})

export const materialListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  group_name: z.string().trim().max(100).optional(),
  active_only: z.coerce.boolean().default(false),
  /** true = chỉ vật tư "chờ Kho rà" (khai nhanh từ form đơn — 0136). */
  needs_review: z.coerce.boolean().optional(),
  page: z.coerce.number().int().positive().default(1),
  page_size: z.coerce.number().int().min(1).max(1000).default(500),
})

// ── Nhập / Xuất / Tồn ──────────────────────────────────────────────────────

/** Phiếu nhập (FR-WMS-02/04): theo đơn đặt (po) hoặc mua ngoài (external). */
export const receiptSchema = z.object({
  material_id: z.string().uuid(),
  qty: z.coerce.number().positive(), // số ĐẠT nhập kho
  qty_rejected: z.coerce.number().min(0).default(0), // QC không đạt (không vào tồn)
  qc_status: z.enum(['pass', 'partial', 'fail']).optional(),
  ref_type: z.enum(['po', 'external']).default('external'),
  ref_no: z.string().trim().max(60).optional().nullable(),
  shelf_location: z.string().trim().max(60).optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
})

/** Phiếu xuất (FR-WMS-05/06): theo LSX (lsx) hoặc thường ngày (daily). */
export const issueSchema = z.object({
  material_id: z.string().uuid(),
  qty: z.coerce.number().positive(),
  ref_type: z.enum(['lsx', 'daily']).default('daily'),
  ref_no: z.string().trim().max(60).optional().nullable(),
  shelf_location: z.string().trim().max(60).optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
})

// ── Phiếu kho nhiều dòng (0017 warehouse_docs) ─────────────────────────────

/** Dòng phiếu nhập: theo dòng PO (po_line_id) hoặc mua ngoài (không có). */
export const receiptDocLineSchema = z
  .object({
    material_id: z.string().uuid(),
    qty: z.coerce.number().positive(), // số ĐẠT vào tồn
    qty_rejected: z.coerce.number().min(0).default(0), // QC loại — KHÔNG vào tồn (BR-10)
    qc_status: z.enum(['pass', 'partial', 'fail']).optional(),
    po_line_id: z.string().uuid().optional().nullable(),
    shelf_location: z.string().trim().max(60).optional().nullable(),
    note: z.string().trim().max(500).optional().nullable(),
    /**
     * Trạng thái của lượng (0194) — 'ok' dùng được ngay · 'qc' chờ kiểm · 'blocked'
     * sai quy cách. Bỏ trống = 'ok'.
     *
     * ĐÂY LÀ ĐƯỜNG MỚI CHO HÀNG KHÔNG ĐẠT, thay cho việc từ chối nhận ngoài hệ
     * thống. `qty_rejected` GIỮ NGUYÊN và không dùng nữa ở luồng mới: nó có 1 dòng
     * trong toàn DB nhưng 20+ chỗ ở Cung ứng đọc (qty_received = qty + qty_rejected),
     * nên gỡ nó là một lượt riêng. Hai đường không đánh nhau — hàng khoá vẫn là
     * `direction='in'` với `qty > 0` nên "NCC đã chở tới" vẫn đếm đủ.
     */
    stock_status: z.enum(['ok', 'qc', 'blocked']).optional(),
    /** Khu/kệ hàng vào (0193). Bỏ trống → service chọn theo trạng thái. */
    bin_id: z.string().uuid().optional().nullable(),
    /**
     * KG CÂN THỰC của lần nhận (01/10/2026). Nhôm / thép mua theo cây nhưng trả
     * tiền theo kg cân — dòng thuộc loại đó thì service BẮT có (`lib/can-kg`).
     * Ghi vào `warehouse_movements.qty2_actual` (cột có từ trước, nay mới ghi).
     */
    qty2_actual: z.coerce.number().positive().max(10_000_000).optional().nullable(),
    /**
     * ĐƠN GIÁ chưa VAT của dòng NGOÀI ĐƠN (30/11/2026). Dòng theo đơn mua bỏ qua
     * trường này — giá lấy từ dòng đơn. Lý do mua lẻ / khác bắt buộc (service kiểm).
     */
    unit_cost: z.coerce.number().min(0).max(1_000_000_000_000).optional().nullable(),
    /**
     * MÃ KHÔNG CÓ TRONG ĐƠN trên phiếu nhận THEO ĐƠN (B2 06/12/2026, `lib/kho-lech-nhan`):
     * 'kem' NCC giao kèm không tính tiền → vào tồn; 'cho' chưa rõ → khu chờ (khoá).
     * Dòng này không gắn dòng đơn; service ghi kèm một sự cố trên đơn cho Cung ứng.
     */
    ngoai_don: z.enum(NGOAI_DON_LOAI).optional().nullable(),
  })
  // Lý do đi theo lô suốt đời nó — Cung ứng đọc đúng câu này để quyết trả NCC
  // hay nhận giá giảm. Chặn ở schema LẪN service: form có thể bỏ qua, API thì không.
  .refine((l) => l.stock_status !== 'blocked' || !!l.note?.trim(), {
    message: 'Dòng khai "khoá" phải ghi lý do',
    path: ['note'],
  })
  /*
   * HAI CÁCH NÓI "hàng này hỏng" PHẢI KHỚP NHAU (sổ §5.2).
   *
   * Form phiếu nhập suy `qc_status` TỪ `stock_status` nên đường đó luôn khớp,
   * nhưng API thì chưa chặn: gọi thẳng route vẫn gửi được `qc_status:'fail'`
   * kèm `stock_status:'ok'` — hàng vừa "không đạt" ở đối chiếu NCC vừa "dùng
   * được" ở kho. Không ai đọc được cặp đó, và nó chỉ lộ ra khi báo cáo chất
   * lượng NCC lệch với tồn.
   *
   * Luật đúng một chiều: `fail` thì lượng KHÔNG được ở trạng thái dùng được.
   * `partial` không ràng buộc — dòng đạt một phần thì phần vào sổ là phần đạt.
   */
  .refine((l) => l.qc_status !== 'fail' || (l.stock_status ?? 'ok') !== 'ok', {
    message:
      'Dòng khai QC "không đạt" thì không thể vào trạng thái dùng được — chọn "Chờ kiểm" hoặc "Khoá"',
    path: ['stock_status'],
  })

/**
 * GHI KG CÂN BỔ SUNG vào phiếu nhập đã ghi sổ (01/10/2026). Kg chỉ là số đo —
 * không đổi tồn — nên cho ghi sau, nhưng BẮT lý do (vết vào Trao đổi của đơn).
 */
export const kgCanBoSungSchema = z.object({
  lines: z
    .array(
      z.object({
        movement_id: z.string().uuid(),
        qty2_actual: z.coerce.number().positive().max(10_000_000),
      }),
    )
    .min(1, 'Chưa ghi kg cho dòng nào')
    .max(200),
  reason: z.string().trim().min(3, 'Ghi lý do (ít nhất 3 ký tự)').max(300),
})

/** Phiếu nhập kho (PNK — FR-WMS-02/03/04). */
export const receiptDocSchema = z
  .object({
    po_id: z.string().uuid().optional().nullable(), // nhập theo đơn đặt (null = mua ngoài)
    /** Nhận cho ĐỢT GIAO nào (0153) — null = không theo đợt (flow cũ, không ép). */
    shipment_id: z.string().uuid().optional().nullable(),
    /** HOÀN KHO từ LSX (K2) — loại trừ với po_id (service enforce). */
    production_order_id: z.string().uuid().optional().nullable(),
    counterparty: z.string().trim().max(200).optional().nullable(), // người giao (mẫu 01-VT)
    /**
     * VÌ SAO có phiếu này (A2) — chỉ có nghĩa với phiếu MUA NGOÀI: nhập theo
     * đơn thì lý do chính là đơn mua, ghi thêm một câu là hai nguồn một sự
     * thật. Cột `warehouse_docs.reason` có sẵn, phiếu nhập trước nay bỏ trống.
     */
    reason: z.string().trim().max(200).optional().nullable(),
    /** Số phiếu giao / hoá đơn NCC (K3) — chìa khoá đối chiếu 3 chiều. */
    supplier_doc_no: z.string().trim().max(60).optional().nullable(),
    /**
     * Ngày chứng từ (K3). Luật lùi ngày ở `lib/ngay-chung-tu-nhap` (05/10/2026):
     * ≤ 7 ngày tự do · 8–60 ngày bắt `backdate_reason` · phiếu lập lại giữ ngày cũ.
     */
    doc_date: z.string().date().optional().nullable(),
    /** Lý do nhập lùi ngày quá 7 ngày — service ghép vào ghi chú phiếu (in lên 01-VT). */
    backdate_reason: z.string().trim().max(300).optional().nullable(),
    /**
     * Phiếu này LẬP LẠI phiếu nhập nào (đã đảo trong hộp Sửa phiếu) — được giữ
     * ngày của phiếu cũ dù cũ hơn 60 ngày. Service kiểm phiếu cũ có thật, đã đảo,
     * và `doc_date` đúng bằng ngày phiếu cũ.
     */
    fix_of_doc_id: z.string().uuid().optional().nullable(),
    /**
     * HOÀN KHO TỪ TỔ (05/12/2026): tổ trả vật tư thừa về kho, KHÔNG gắn lệnh sản xuất —
     * Kho không còn đi theo lệnh. Mã lý do N3; `counterparty` là tổ trả. Loại trừ với đơn đặt / lệnh.
     */
    hoan_kho: z.boolean().optional(),
    /** Nơi trả (0311) — hoàn kho ghi vào Sổ xuất của nơi đó dưới dạng dòng âm. */
    recipient_id: z.string().uuid().optional().nullable(),
    note: z.string().trim().max(2000).optional().nullable(),
    // Nhận VƯỢT số còn thiếu của đơn: mặc định chặn (409 OVER_RECEIPT). NCC giao
    // dư là chuyện có thật — người nhận xác nhận thì gửi lại kèm cờ + lý do
    // (ghi vào ghi chú phiếu). Cùng lối với override_reserved của phiếu xuất.
    allow_over: z.coerce.boolean().default(false),
    over_reason: z.string().trim().max(500).optional().nullable(),
    /**
     * PHẦN DƯ NCC KHÔNG TÍNH TIỀN (07/12/2026, `lib/kho-nhan-du`): chỉ đi cùng
     * `allow_over`. true → phần vượt số còn thiếu tách thành dòng riêng giá 0;
     * false / bỏ trống → tính tiền theo giá đơn như trước.
     */
    over_free: z.boolean().optional(),
    /**
     * NHẬN DƯ THEO TỪNG DÒNG (11/12/2026, `lib/kho-doi-chieu`): hộp "Đối chiếu với
     * đơn" của Kho gửi mỗi dòng đơn dư một mục — tính tiền hay không + lý do. Có
     * mục là ngầm `allow_over`; dòng dư nào thiếu mục thì máy chủ chặn. Màn nhận
     * hàng bên Cung ứng vẫn dùng bộ `allow_over`/`over_reason`/`over_free` cũ.
     */
    over_lines: z
      .array(
        z.object({
          po_line_id: z.string().uuid(),
          free: z.boolean(),
          reason: z.string().trim().min(1, 'Ghi lý do nhận dư').max(300),
        }),
      )
      .max(200)
      .optional(),
    lines: z.array(receiptDocLineSchema).min(1, 'Phiếu phải có ít nhất 1 dòng').max(200),
    /**
     * LỆCH GHI TRÊN DÒNG (B3 06/12/2026, `lib/kho-lech-nhan`) — mỗi mục thành một sự
     * cố trên đơn. Phần sai / hỏng đi kèm một dòng `blocked` cùng dòng đơn trong
     * `lines` (form tách sẵn bằng `tachDongGui`); phần thiếu không đổi tồn.
     */
    lech: z
      .array(
        z.object({
          po_line_id: z.string().uuid(),
          loai: z.enum(LECH_LOAI),
          qty: z.coerce.number().positive('Ghi số lượng lệch'),
          ghi_chu: z.string().trim().max(300).default(''),
        }),
      )
      .max(200)
      .optional(),
  })
  .refine((d) => !d.allow_over || !!d.over_reason?.trim(), {
    message: 'Nhận vượt số còn thiếu phải kèm lý do',
    path: ['over_reason'],
  })
  .refine((d) => !d.lines.some((l) => l.ngoai_don) || !!d.po_id, {
    message: 'Mã ngoài đơn chỉ ghi trên phiếu nhận theo đơn',
    path: ['lines'],
  })
  .refine((d) => !d.lech?.length || !!d.po_id, {
    message: 'Lệch chỉ ghi trên phiếu nhận theo đơn',
    path: ['lech'],
  })
  .refine((d) => !d.shipment_id || !!d.po_id, {
    message: 'Nhận theo đợt giao thì phải chọn đơn đặt (PO)',
    path: ['shipment_id'],
  })
  .refine((d) => !(d.hoan_kho && (d.po_id || d.production_order_id)), {
    message: 'Hoàn kho từ tổ không gắn đơn đặt / lệnh sản xuất',
    path: ['hoan_kho'],
  })
  .refine((d) => !(d.po_id && d.production_order_id), {
    message: 'Một phiếu hoặc nhận từ NCC hoặc hoàn kho từ LSX — không trộn',
    path: ['production_order_id'],
  })
  .superRefine((d, ctx) => {
    // Phiếu lập lại: ngày phiếu cũ chỉ service biết — service kiểm thay (stock.service).
    if (d.fix_of_doc_id) return
    const kq = kiemNgayChungTu({
      docDate: d.doc_date,
      today: todayVn(),
      lyDo: d.backdate_reason,
    })
    if (kq.muc !== 'ok')
      ctx.addIssue({
        code: 'custom',
        message: kq.message,
        path: [kq.muc === 'can_ly_do' ? 'backdate_reason' : 'doc_date'],
      })
  })

export const issueDocLineSchema = z.object({
  material_id: z.string().uuid(),
  qty: z.coerce.number().positive(),
  shelf_location: z.string().trim().max(60).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
  /** Đơn vị người gõ khi khác ĐVT kho + số đã gõ (0316). Máy chủ kiểm lại với hệ số lưu. */
  dv: z.string().trim().min(1).max(30).optional().nullable(),
  so_dv: z.coerce.number().positive().optional().nullable(),
})

/** Phiếu xuất kho (PXK — FR-WMS-05/06). BR-09: xuất theo LSX phải gắn LSX. */
export const issueDocSchema = z
  .object({
    kind: z.enum(['lsx', 'daily']),
    production_order_id: z.string().uuid().optional().nullable(),
    counterparty: z.string().trim().max(200).optional().nullable(), // người nhận (mẫu 02-VT)
    /*
      TỔ NHẬN (0194) — `counterparty` là TÊN người, tổ là ĐƠN VỊ. Gõ "anh Tuấn"
      thì tháng sau không ai biết anh Tuấn thuộc tổ nào, và không cộng được
      "tổ Phôi tháng này lĩnh bao nhiêu". Hai ô này bổ sung nhau, không thay thế.
    */
    team_department_id: z.string().uuid().optional().nullable(),
    /** NƠI NHẬN (0311): danh mục tổ / khoán / khác — để truy vết "đã xuất gì cho nơi này". */
    recipient_id: z.string().uuid().optional().nullable(),
    /**
     * MÃ LÝ DO XUẤT — quyết định tiền đi về đâu: cấp SX vào giá thành lệnh,
     * sửa máy / nội bộ là chi phí chung, huỷ là tổn thất.
     *
     * Nhận mã của CẢ HAI bộ đang tồn tại (xem ghi chú ở đầu file) — bộ nào
     * cũng phải là mã XUẤT thật, không phải chuỗi tự do. Khi chốt gộp về một
     * bộ thì siết lại thành một vế.
     */
    reason_code: z
      .string()
      .trim()
      .max(32)
      .refine((v) => (laMaLyDo(v) && timMaLyDo(v)?.huong === 'out') || laMaLyDoXuat(v), {
        message: 'Mã lý do không hợp lệ hoặc không phải mã xuất',
      })
      .optional()
      .nullable(),
    reason: z.string().trim().max(500).optional().nullable(), // diễn giải lý do
    /** Ngày chứng từ (K3) — cùng luật lùi ≤7 ngày với PNK (service không ép thêm). */
    doc_date: z.string().date().optional().nullable(),
    note: z.string().trim().max(2000).optional().nullable(),
    // Lấn phần tồn đang GIỮ cho LSX khác: mặc định chặn (409 RESERVED_CONFLICT).
    // Người dùng xác nhận vẫn xuất → gửi lại kèm cờ + lý do (ghi vào ghi chú phiếu).
    override_reserved: z.coerce.boolean().default(false),
    override_reason: z.string().trim().max(500).optional().nullable(),
    lines: z.array(issueDocLineSchema).min(1, 'Phiếu phải có ít nhất 1 dòng').max(200),
  })
  .refine((d) => d.kind !== 'lsx' || !!d.production_order_id, {
    message: 'BR-09: xuất theo LSX phải chọn LSX',
  })
  /*
   * MÃ QUYẾT ĐỊNH TRƯỜNG NÀO BẮT BUỘC (0197) — đây là chỗ luật đó có hiệu lực
   * lần đầu. X4 (huỷ) và X7 (khác) đòi diễn giải; không đòi thì "Khác" thành
   * cái thùng rác nuốt mọi phiếu và cả bộ mã mất tác dụng.
   */
  .refine((d) => !doiUngBatBuoc(d.reason_code).includes('reason') || !!d.reason?.trim(), {
    message: 'Mã lý do này bắt buộc ghi rõ diễn giải',
    path: ['reason'],
  })
  .refine((d) => !d.override_reserved || !!d.override_reason?.trim(), {
    message: 'Xuất vượt khả dụng phải kèm lý do',
    path: ['override_reason'],
  })
  // Nhận CẢ bộ mã X1–X7 (0197 — màn Xuất gửi bộ này) lẫn bộ mã chữ đời trước,
  // cùng luật với ô reason_code ở trên. Trước 05/12/2026 refine này chỉ nhận bộ
  // cũ, nên phiếu X6 bị chặn dù ô reason_code đã cho qua.
  .refine(
    (d) =>
      !d.reason_code ||
      (laMaLyDo(d.reason_code) && timMaLyDo(d.reason_code)?.huong === 'out') ||
      laMaLyDoXuat(d.reason_code),
    { message: 'Mã lý do xuất không hợp lệ', path: ['reason_code'] },
  )
  // "Khác" mà bỏ trống diễn giải thì nó thành thùng rác nuốt mọi phiếu, và bộ
  // mã mất luôn tác dụng phân loại.
  .refine((d) => !thieuDienGiai(d.reason_code, d.reason), {
    message: 'Chọn "Khác" thì phải ghi rõ lý do',
    path: ['reason'],
  })

/** Dòng kiểm kê: số ĐẾM THỰC TẾ — tồn sổ server tự đọc lại lúc ghi (0077). */
export const stocktakeDocLineSchema = z.object({
  material_id: z.string().uuid(),
  counted_qty: z.coerce.number().min(0),
  note: z.string().trim().max(500).optional().nullable(),
})

/** Phiếu kiểm kê (KK — 0077): biên bản mọi dòng đã đếm; dòng lệch sinh movement adjust. */
export const stocktakeDocSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(), // định kỳ / đột xuất…
  note: z.string().trim().max(2000).optional().nullable(),
  lines: z
    .array(stocktakeDocLineSchema)
    .min(1, 'Phiếu kiểm kê phải có ít nhất 1 dòng')
    .max(1000)
    .refine(
      (lines) => new Set(lines.map((l) => l.material_id)).size === lines.length,
      'Vật tư bị trùng dòng',
    ),
})

export const docListQuerySchema = z.object({
  kind: z.enum(['receipt', 'issue', 'transfer', 'stocktake']).optional(),
  page: z.coerce.number().int().positive().default(1),
  page_size: z.coerce.number().int().min(1).max(200).default(50),
})

export const stockListQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  group_name: z.string().trim().max(100).optional(),
  low_only: z.coerce.boolean().default(false), // chỉ vật tư tồn dưới mức tối thiểu
})

export const movementListQuerySchema = z.object({
  material_id: z.string().uuid().optional(),
  direction: z.enum(['in', 'out']).optional(),
  page: z.coerce.number().int().positive().default(1),
  page_size: z.coerce.number().int().min(1).max(200).default(50),
})

/**
 * Khu/kệ (0193). Mã VIẾT HOA, không dấu, không khoảng trắng — nó hiện trên
 * biển hiệu ngoài kho và trên phiếu in, nên phải gõ lại được không nhầm.
 */
export const binCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Mã khu không được để trống')
    .max(20)
    .regex(/^[A-Za-z0-9-]+$/, 'Mã khu chỉ gồm chữ, số và dấu gạch ngang'),
  name: z.string().trim().max(120).optional().nullable(),
  kind: z.enum(['store', 'receiving', 'blocked', 'scrap']).default('store'),
})

export const binUpdateSchema = z
  .object({
    name: z.string().trim().max(120).optional().nullable(),
    is_active: z.coerce.boolean().optional(),
  })
  .refine((d) => d.name !== undefined || d.is_active !== undefined, {
    message: 'Không có gì để sửa',
  })

/**
 * Phiếu ĐIỀU CHUYỂN (DCK — 0193). Cất hàng và đổi trạng thái đi chung đường:
 * cả hai đều là "ra khỏi chỗ cũ, vào chỗ mới".
 */
export const transferDocSchema = z.object({
  reason: z.string().trim().max(500).optional().nullable(),
  note: z.string().trim().max(2000).optional().nullable(),
  lines: z
    .array(
      z
        .object({
          material_id: z.string().uuid(),
          qty: z.coerce.number().positive(),
          from_bin_id: z.string().uuid(),
          to_bin_id: z.string().uuid(),
          stock_status: z.enum(['ok', 'qc', 'blocked']).default('ok'),
          note: z.string().trim().max(500).optional().nullable(),
        })
        // Chặn ở BIÊN chứ không chỉ ở service: form có thể bỏ sót, API thì không.
        .refine((l) => l.from_bin_id !== l.to_bin_id, {
          message: 'Kệ đi và kệ đến trùng nhau',
          path: ['to_bin_id'],
        }),
    )
    .min(1, 'Phiếu chuyển phải có ít nhất 1 dòng')
    .max(200),
})

/**
 * GỘP MÃ (0326, 21/12/2026) — xem trước: `ids` là các mã đã tích (cách nhau dấu
 * phẩy), `keep` là mã giữ đang chọn (bỏ trống = máy gợi ý theo `nenGiu`).
 */
export const materialMergePreviewSchema = z.object({
  ids: z
    .string()
    .transform((s) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))])
    .pipe(z.array(z.string().uuid()).min(2, 'Gộp cần từ 2 mã').max(GOP_TOI_DA, `Gộp tối đa ${GOP_TOI_DA} mã một lượt`)), // prettier-ignore
  keep: z.string().uuid().optional(),
})

/** Gộp: `drops` vào `keep`, `name` = tên sau gộp (bỏ trống = giữ tên mã giữ). */
export const materialMergeSchema = z.object({
  keep: z.string().uuid(),
  drops: z
    .array(z.string().uuid())
    .min(1)
    .max(GOP_TOI_DA - 1),
  name: z.string().trim().min(1).max(200).optional(),
})

/**
 * NGỪNG DÙNG / DÙNG LẠI một mã (05/10/2026, Bản 11 · V2). Ngừng thì BẮT lý do
 * (vào sổ vết, hiện lại ở dải báo đầu panel); dùng lại thì không.
 */
export const materialActiveSchema = z
  .object({
    active: z.boolean(),
    reason: z.string().trim().max(300).optional(),
  })
  // 18/12/2026: ≥ 3 ký tự để lọt 12/20 lý do "không" — nay dùng chung luật với
  // hộp thoại và service (`lyDoNgungLoi`).
  .refine((v) => v.active || lyDoNgungLoi(v.reason) == null, {
    message: `Ghi rõ lý do ngừng dùng (ít nhất ${LY_DO_TOI_THIEU} ký tự)`,
    path: ['reason'],
  })
export type MaterialActiveInput = z.infer<typeof materialActiveSchema>
