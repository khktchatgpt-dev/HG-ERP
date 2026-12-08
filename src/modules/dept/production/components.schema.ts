import { z } from 'zod'

/**
 * Bảng chi tiết (component) theo LSX — NHẬP TAY bởi Kế hoạch, BOM chỉ tham
 * khảo (plan-lsx-components, SRS FR-MD-02/03). PUT gửi trọn bảng; server ghép THEO DÒNG (lib/ghep-bang-chi-tiet) — dòng đã có sổ
 * sửa được, chỉ không bỏ được.
 */
export const componentLineSchema = z.object({
  // id dòng đang có (30/11/2026): lưu theo dòng giữ được sổ đã gắn vào dòng đó.
  id: z.string().uuid().optional().nullable(),
  production_order_line_id: z.string().uuid(), // chi tiết thuộc dòng SP nào trong lệnh
  // 'part' = chi tiết (đếm ở phôi); 'assembly' = cụm (đếm từ hàn — 0088).
  kind: z.enum(['part', 'assembly']).default('part'),
  cluster: z.string().trim().max(100).optional().nullable(), // "CỤM TỰA"
  name: z.string().trim().min(1, 'Nhập tên chi tiết').max(200), // "TAY+TỰA"
  // Nhóm vật tư sao từ hồ sơ SP (0174) — quyết định chi tiết đi qua công đoạn
  // nào; NGU_KIM (vít/bulong) là hàng mua, không vào sổ sản lượng.
  group_code: z.string().trim().max(30).optional().nullable(),
  material_id: z.string().uuid().optional().nullable(), // được để trống — chưa vào nhu cầu mua
  material_type: z.string().trim().max(50).optional().nullable(), // TRÒN/ĐẶC/HỘP…
  spec_thickness_mm: z.coerce.number().positive().optional().nullable(),
  spec_width_mm: z.coerce.number().positive().optional().nullable(),
  spec_length_mm: z.coerce.number().positive().optional().nullable(),
  // Độ dày thành ống (mm); để trống = thanh đặc — 0089.
  wall_thickness_mm: z.coerce.number().positive().optional().nullable(),
  unit: z.string().trim().max(20).optional().nullable(), // ĐVT: cái/cụm/bộ/kg/m
  qty_per_unit: z.coerce.number().positive(), // chi tiết: CT/SP · cụm: cụm/SP
  dm_kg: z.coerce.number().min(0).optional().nullable(), // kg / 1 chi tiết (hoặc / 1 cụm)
  pcs_per_bar: z.coerce.number().positive().optional().nullable(), // chi tiết / 1 cây
  // Số chi tiết dùng cho 1 cụm cùng `cluster` (dòng chi tiết; cụm để trống).
  qty_per_assembly: z.coerce.number().positive().optional().nullable(),
  // Công đoạn đầu chuỗi (cụm bắt đầu ở hàn); null = từ đầu lộ trình.
  first_stage: z.string().trim().max(50).optional().nullable(),
  // Công đoạn cuối của chi tiết/cụm (tuỳ SP — không sơn thì cuối là nguội);
  // null = công đoạn cuối danh mục.
  final_stage: z.string().trim().max(50).optional().nullable(),
  // Lộ trình CHỤP từ hồ sơ SP lúc định hình (0288) — mã công đoạn đúng thứ tự;
  // null = suy theo nhóm vật tư như cũ. Kế hoạch lệnh vẫn thắng khi có.
  stages: z.array(z.string().trim().min(1).max(50)).max(20).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
})

/**
 * Trần số dòng một lượt Lưu. Màn gửi TRỌN bảng của lệnh (máy chủ ghép theo dòng), nên
 * trần phải cao hơn lệnh lớn nhất: đo 07/12/2026 lệnh 02 ROSCO 1.498 dòng, 01 GIGA
 * 1.053, 01 LAURA 607 — trần cũ 500 làm mọi lượt Lưu ở ba lệnh đó bị từ chối (400) từ
 * khi chúng vượt 500 dòng, thống kê sửa xong không ghi được. 5.000 dòng ≈ 2,4 MB, còn
 * dưới trần thân request 4,5 MB của Vercel.
 */
export const BANG_CHI_TIET_TOI_DA = 5000

export const componentsSaveSchema = z.object({
  lines: z
    .array(componentLineSchema)
    .max(
      BANG_CHI_TIET_TOI_DA,
      `Bảng chi tiết vượt ${BANG_CHI_TIET_TOI_DA.toLocaleString('vi-VN')} dòng một lệnh — báo quản trị để nâng trần`,
    ),
  /** Khởi tạo định mức hồ sơ SP từ bảng này cho SP CHƯA có BOM (user chốt
   *  23/08/2026) — SP đã có định mức thì tự bỏ qua, không bao giờ đè. */
  seed_profile: z.boolean().default(false),
  /** Ghi ngược lộ trình CỤM của bảng này lên hồ sơ SP (04/11/2026, chủ dự án:
   *  kế hoạch định hình trên lệnh là đường chính, hồ sơ SP đi theo). Mặc định
   *  bật; tắt khi lệnh là ngoại lệ một lần. */
  sync_profile_routes: z.boolean().default(true),
  /** Đã xác nhận xoá kèm số (sổ / gia công / giao nhận) của dòng bị bỏ — 03/12/2026. */
  delete_numbers: z.boolean().default(false),
  /**
   * SỐ CỤM / SP thống kê khai trên lệnh (13/11/2026, chủ dự án: "chưa có định
   * mức từ BOM thì thống kê có tự tạo để nhập liệu được không"). Đi cùng cờ
   * `sync_profile_routes`: ghi ngược lên `technical_product_clusters.qty_per_product`
   * để màn Ghi sản lượng hết báo "chưa có" và lệnh sau khỏi khai lại.
   */
  cluster_qty: z
    .array(
      z.object({
        production_order_line_id: z.string().uuid(),
        cluster: z.string().trim().min(1).max(200),
        qty: z.number().positive('Số cụm / SP phải > 0').max(1000),
      }),
    )
    // Một dòng cụm một phần tử — cùng trần với `lines` (trần 500 cũ chặn như trên).
    .max(BANG_CHI_TIET_TOI_DA)
    .default([]),
})

export const componentsSuggestQuerySchema = z.object({
  source: z.enum(['bom', 'previous']),
})
