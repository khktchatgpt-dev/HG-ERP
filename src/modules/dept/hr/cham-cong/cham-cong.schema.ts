import { z } from 'zod'
import { LY_DO_NGHI } from '@/lib/nhan-su/bien-dong'
import { LOAI_HD } from '@/lib/nhan-su/hop-dong'
import { COT_SUA } from '@/lib/nhan-su/sua-bang'

/** Tháng của bảng công: 'YYYY-MM'. */
export const bangCongQuerySchema = z.object({
  thang: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng phải dạng YYYY-MM'),
})

const ngay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải dạng YYYY-MM-DD')

/** Khoảng ngày lấy về từ máy, tính cả hai đầu; tối đa 1 năm một lần. */
export const keoSchema = z
  .object({ tu: ngay, den: ngay })
  .refine((v) => v.den >= v.tu, {
    message: '"Đến ngày" phải sau hoặc bằng "Từ ngày"',
    path: ['den'],
  })
  .refine((v) => (Date.parse(v.den) - Date.parse(v.tu)) / 86400_000 <= 366, {
    message: 'Mỗi lần lấy tối đa 1 năm',
    path: ['den'],
  })

const hoTen = z
  .string()
  .trim()
  .min(2, 'Họ tên quá ngắn')
  .max(120, 'Họ tên tối đa 120 ký tự')
/** Bộ phận / tổ gõ tự do (rỗng = chưa có). */
const boPhan = z
  .string()
  .trim()
  .max(80, 'Bộ phận tối đa 80 ký tự')
  .transform((v) => v || null)
const uuid = z.string().uuid()

/** Sửa một nhân viên chấm công. */
export const nhanVienSuaSchema = z.object({
  full_name: hoTen,
  team: boPhan,
  shift_id: uuid,
  /** Không chấm công — không quẹt máy, không bị tính thiếu công. */
  attendance_exempt: z.boolean(),
  /** Sửa chức danh tại chỗ (điền dữ liệu); đổi chức danh thật thì dùng biến động Chuyển. */
  job_title: z
    .string()
    .trim()
    .max(80)
    .transform((v) => v || null)
    .nullable()
    .optional(),
})

const chucDanh = z
  .string()
  .trim()
  .max(80, 'Chức danh tối đa 80 ký tự')
  .transform((v) => v || null)
const ghiChu = z
  .string()
  .trim()
  .max(300)
  .transform((v) => v || null)
  .optional()

/**
 * Tuyển vào (0248) — mã là số trên máy chấm công (bỏ số 0 đầu), hoặc tự cấp KCC-NNN khi
 * người này không chấm công (Q3).
 */
export const nhanVienTuyenSchema = z
  .object({
    khong_cham: z.boolean(),
    code: z
      .string()
      .trim()
      .regex(/^\d{1,9}$/, 'Mã NV là số trên máy chấm công')
      .transform((v) => v.replace(/^0+(?=\d)/, ''))
      .optional(),
    full_name: hoTen,
    hire_date: ngay,
    team: boPhan,
    shift_id: uuid,
    job_title: chucDanh.optional(),
    /** Ghép luôn mã trên máy này (dòng `hr_device_users`) — khi tạo từ "mã chưa ghép". */
    device_user_id: uuid.optional(),
    note: ghiChu.optional(),
    /**
     * Thông tin cá nhân hỏi ngay lúc tuyển (B3, bản vẽ 02/11/2026 mục C). Bảng đã chuẩn hoá
     * (ngày ISO, chỉ chữ số); cần quyền hr.employee.private.
     */
    ca_nhan: z
      .object({
        gender: z.enum(['male', 'female']).optional(),
        birth_date: ngay.optional(),
        national_id: z
          .string()
          .regex(/^(\d{9}|\d{12})$/, 'Số CCCD 12 chữ số (CMND 9 số)')
          .optional(),
        phone: z
          .string()
          .regex(/^0\d{9,10}$/, 'Số điện thoại VN 10 chữ số, bắt đầu bằng 0')
          .optional(),
        current_address: z.string().trim().min(1).max(300).optional(),
      })
      .optional(),
  })
  .refine((v) => v.khong_cham || !!v.code, {
    message: 'Nhập mã trên máy chấm công, hoặc chọn "Không chấm công"',
    path: ['code'],
  })

/** Một biến động trên hồ sơ một người (0248). */
export const bienDongSchema = z.discriminatedUnion('viec', [
  z.object({ viec: z.literal('ngay_vao'), ngay: ngay.nullable() }),
  z.object({
    viec: z.literal('nghi'),
    leave_date: ngay,
    reason: z.enum(LY_DO_NGHI),
    note: ghiChu,
  }),
  z.object({ viec: z.literal('huy_nghi') }),
  z.object({ viec: z.literal('lam_lai'), hire_date: ngay, note: ghiChu }),
  z.object({
    viec: z.literal('chuyen'),
    effective_date: ngay,
    team: boPhan,
    job_title: chucDanh,
    note: ghiChu,
  }),
])

/** Đổi ca và/hoặc bộ phận cho nhiều người một lần. */
export const nhanVienHangLoatSchema = z
  .object({
    ids: z.array(uuid).min(1, 'Chưa chọn ai').max(500),
    shift_id: uuid.optional(),
    team: boPhan.optional(),
  })
  .refine((v) => v.shift_id !== undefined || v.team !== undefined, {
    message: 'Chọn ca hoặc bộ phận cần đổi',
  })

/** Ghép (employee_id = người) hoặc gỡ (null) một mã trên máy. */
export const ghepMaSchema = z.object({
  device_user_id: uuid,
  employee_id: uuid.nullable(),
  /** Người đang "không chấm công" thì chuyển luôn sang quẹt máy (hồ sơ NV, 15/12/2026). */
  quet_may: z.boolean().optional(),
})

/** Hồ sơ NV › Mã trên máy: tìm theo số (tuỳ chọn) + gợi ý theo tên của nhân viên `nv`. */
export const timMaQuerySchema = z.object({
  nv: uuid,
  so: z.string().max(20).optional(),
})

/** Ngăn "Chấm công một người": mã NV + khoảng ngày (tối đa 1 năm, câu 16). */
export const motNguoiQuerySchema = z
  .object({ ma: z.string().trim().min(1, 'Thiếu mã NV').max(20), tu: ngay, den: ngay })
  .refine((v) => v.den >= v.tu, {
    message: '"Đến ngày" phải sau hoặc bằng "Từ ngày"',
    path: ['den'],
  })
  .refine((v) => (Date.parse(v.den) - Date.parse(v.tu)) / 86400_000 < 366, {
    message: 'Mỗi lần xem tối đa 1 năm',
    path: ['den'],
  })

const gio = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Giờ phải dạng HH:MM')
  .transform((v) => (v.length === 5 ? `${v}:00` : v))
const chu = (max: number, ten: string) =>
  z.string().trim().max(max, `${ten} tối đa ${max} ký tự`)

/** Gửi một điều chỉnh chấm công (bản vẽ DieuChinh, câu 22–25). */
export const dieuChinhGuiSchema = z.discriminatedUnion('loai', [
  z.object({
    loai: z.literal('add_punch'),
    ma: z.string().trim().min(1),
    ngay,
    gio,
    chieu: z.enum(['in', 'out']),
    lyDo: chu(200, 'Lý do').min(2, 'Ghi lý do'),
    canCu: chu(300, 'Căn cứ').optional(),
  }),
  z.object({
    loai: z.literal('ignore_punch'),
    ma: z.string().trim().min(1),
    ngay,
    gio,
    lyDo: chu(200, 'Lý do').min(2, 'Ghi lý do'),
    canCu: chu(300, 'Căn cứ').optional(),
  }),
  z.object({
    loai: z.literal('leave'),
    ma: z.string().trim().min(1),
    ngay,
    nghi: z.enum(['annual', 'sick', 'personal', 'business_trip', 'unpaid']),
    lyDo: chu(200, 'Lý do').min(2, 'Ghi lý do'),
    canCu: chu(300, 'Căn cứ').optional(),
  }),
])
export type DieuChinhGui = z.infer<typeof dieuChinhGuiSchema>

/** Duyệt / từ chối / rút một (hoặc nhiều) điều chỉnh. */
export const dieuChinhQuyetSchema = z
  .object({
    ids: z.array(uuid).min(1).max(500),
    viec: z.enum(['duyet', 'tu_choi', 'rut']),
    ghiChu: chu(300, 'Ghi chú').optional(),
  })
  .refine((v) => v.viec !== 'tu_choi' || (v.ghiChu ?? '').length >= 2, {
    message: 'Từ chối phải ghi lý do',
    path: ['ghiChu'],
  })

/** Ghi / bỏ tick làm trưa: `phut` null = bỏ tick. */
export const truaSchema = z.object({
  muc: z
    .array(
      z.object({
        ma: z.string().trim().min(1),
        ngay: z
          .string()
          .regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, 'Ngày phải dạng YYYY-MM-DD'),
        phut: z.number().int().min(1).max(240).nullable(),
      }),
    )
    .min(1)
    .max(500),
})

/** Đổi cách tính giờ công của một bộ phận. */
export const cachTinhSchema = z.object({
  boPhan: z.string().trim().min(1).max(120),
  cachTinh: z.enum(['khung', 'ngay', 'du']),
})

// ── Cách tính công (B2, 0243) ─────────────────────────────────────────────

const phutTrongNgay = z.number().int().min(0).max(2880)
const pt = z.number().min(0, 'Hệ số không âm').max(1000, 'Hệ số tối đa 1000 %')

export const banMoiSchema = z.object({ tuBan: z.string().uuid() })

export const banLuuSchema = z
  .object({
    quyTac: z
      .object({
        truaTu: phutTrongNgay,
        truaDen: phutTrongNgay,
        anHanPhut: z.number().int().min(0).max(120),
        lamTronRaKieu: z.enum(['bac_thang', 'xuong_30']),
        nguongNuaGio: z.number().int().min(0).max(59),
        nguongDuGio: z.number().int().min(0).max(59),
        lamTronVaoChieu: z.boolean(),
        lamTronVaoToi: z.boolean(),
        tinhDenSom: z.boolean(),
        denSomTu: phutTrongNgay,
        caDemDen: phutTrongNgay,
        phutMotCong: z.number().int().min(60).max(720),
        heSoTrua: z.number().min(0).max(10),
        phutTruaMacDinh: z.number().int().min(1).max(240),
      })
      .optional(),
    khung: z
      .array(
        z.object({
          ma: z.string().regex(/^K[1-9]$/),
          ten: z.string().trim().min(1, 'Khung cần tên').max(60),
          tu: phutTrongNgay,
          den: phutTrongNgay,
          boPhanLo: z.boolean(),
          hanhChinh: z.boolean(),
          /** Khung ca đêm (0278) — bản cũ không gửi cờ này. */
          caDem: z.boolean().default(false),
        }),
      )
      .min(1)
      .max(9)
      .optional(),
    heSo: z
      .array(
        z.object({
          loai: z.enum(['frame', 'leave']),
          ma: z.string().min(1).max(20),
          ngay: z.enum(['thuong', 'cn', 'le', 'any']),
          pt: pt.nullable(),
          lyDo: z.string().trim().max(300, 'Lý do tối đa 300 ký tự').nullable(),
        }),
      )
      .max(100)
      .optional(),
  })
  .refine((v) => v.quyTac || v.khung || v.heSo, { message: 'Không có gì để lưu' })

export const banApDungSchema = z.object({
  tuKy: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ phải dạng YYYY-MM'),
})

// ── Kỳ công (B3, 0244) ───────────────────────────────────────────────────

export const kyThangSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ phải dạng YYYY-MM')

const lyDoThem = z.enum(['ngoai_gio', 'chu_nhat', 'khac'])

export const kyViecSchema = z.discriminatedUnion('viec', [
  z.object({
    viec: z.literal('xac_nhan'),
    to: z.string().trim().min(1).max(120),
    dongY0: z.boolean(),
  }),
  z.object({ viec: z.literal('bo_xac_nhan'), to: z.string().trim().min(1).max(120) }),
  z.object({ viec: z.literal('chot') }),
  z.object({
    viec: z.literal('xin_mo'),
    lyDo: z.string().trim().min(5, 'Ghi lý do xin mở lại (ít nhất 5 ký tự)').max(300),
  }),
  z.object({ viec: z.literal('rut_xin') }),
  z.object({
    viec: z.literal('quyet_mo'),
    dongY: z.boolean(),
    ghiChu: z.string().trim().max(300).optional(),
  }),
  z.object({
    viec: z.literal('dat_khoang'),
    tu: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải dạng YYYY-MM-DD'),
    den: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải dạng YYYY-MM-DD'),
    lyDo: z.string().trim().max(300).optional(),
  }),
  // Công nhập tay khối A (0262): công null = xoá dòng (về "chưa nhập"). Kiểm chi tiết ở
  // `kiemNhap` (service) — biên zod chỉ chặn kiểu và khoảng thô.
  // Khối B — công cộng thêm ngoài máy (bước 3). Kiểm chi tiết ở `kiemThem` (service).
  z.object({
    viec: z.literal('them_cong'),
    dong: z
      .array(
        z.object({
          ma: z.string().trim().min(1).max(40),
          cong: z.number().min(0).max(31).nullable(),
          lyDo: lyDoThem,
          ghiChu: z.string().trim().max(300).nullable().optional(),
        }),
      )
      .min(1)
      .max(300),
  }),
  z.object({
    viec: z.literal('sua_cong'),
    id: z.string().uuid(),
    ma: z.string().trim().min(1).max(40),
    cong: z.number().min(0).max(31).nullable(),
    lyDo: lyDoThem,
    ghiChu: z.string().trim().max(300).nullable().optional(),
  }),
  z.object({ viec: z.literal('xoa_cong'), id: z.string().uuid() }),
])

// ── Hồ sơ lương (B4, 0245) ───────────────────────────────────────────────

const tien = z.number().min(0, 'Số tiền không âm').max(10_000_000_000).nullable()
const kyLuong = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Kỳ phải dạng YYYY-MM')
const giaTriNap = z.record(z.string(), z.string().max(200))

export const luongViecSchema = z.discriminatedUnion('viec', [
  z.object({
    viec: z.literal('ban'),
    employeeId: z.string().uuid(),
    tuKy: kyLuong,
    cachTra: z.enum(['daily', 'monthly']),
    donGia: tien,
    luongThang: tien,
    luongBh: tien,
    coBh: z.boolean(),
    npt: z.number().int().min(0).max(20),
    khauTru10: z.boolean().default(false),
    ghiChu: z.string().trim().max(300).nullable(),
    phuCap: z.record(z.string().uuid(), z.number().min(0).max(1_000_000_000)),
    // 0254 — khớp sổ KT: tăng ca khoán đ/giờ, trừ đoàn phí, cách tính từng dòng phụ cấp
    tangCaGio: z.number().min(0).max(10_000_000).nullable().optional(),
    doanPhi: z.boolean().optional(),
    phuCapCach: z
      .record(
        z.string().uuid(),
        z.object({
          cach: z.enum(['chia', 'nhan', 'co_dinh']),
          chia: z.number().positive().max(366).nullable(),
          coTangCa: z.boolean(),
        }),
      )
      .optional(),
  }),
  z.object({
    viec: z.literal('rieng'),
    employeeId: z.string().uuid(),
    cccd: z
      .string()
      .trim()
      .regex(/^(\d{9}|\d{12})?$/, 'CCCD 12 số (CMND cũ 9 số)')
      .optional(),
    mst: z
      .string()
      .trim()
      .regex(/^(\d{10}|\d{12}|\d{13})?$/, 'MST 10, 12 hoặc 13 số')
      .optional(),
    nganHang: z.string().trim().max(60).optional(),
    stk: z
      .string()
      .trim()
      .regex(/^[0-9A-Za-z]{0,30}$/, 'Số tài khoản chỉ gồm chữ số')
      .optional(),
    ngayVao: z
      .string()
      .regex(/^(\d{4}-\d{2}-\d{2})?$/)
      .optional(),
  }),
  z.object({
    viec: z.literal('hien'),
    employeeId: z.string().uuid(),
    truong: z.enum(['bank_account', 'national_id', 'tax_code']),
  }),
  z.object({
    viec: z.literal('don_gia_to'),
    to: z.string().trim().min(1).max(120),
    tuKy: kyLuong,
    donGia: z.number().min(1).max(100_000_000),
    ghiDe: z.boolean(),
  }),
  z.object({ viec: z.literal('nap_xem'), text: z.string().min(1).max(500_000) }),
  z.object({
    viec: z.literal('nap_ghi'),
    tuKy: kyLuong,
    dong: z
      .array(z.object({ employeeId: z.string().uuid(), giaTri: giaTriNap }))
      .min(1)
      .max(2000),
  }),
  z.object({
    viec: z.literal('phu_cap'),
    id: z.string().uuid().optional(),
    ten: z.string().trim().min(1).max(60),
    tinhBh: z.boolean(),
    chiuThue: z.boolean(),
    dangDung: z.boolean(),
  }),
])

// ── Bảng lương (B5, 0246) ───────────────────────────────────────────────

export const bangLuongViecSchema = z.discriminatedUnion('viec', [
  z.object({ viec: z.literal('tinh') }),
  z.object({ viec: z.literal('gui'), ghiChu: z.string().trim().max(500).nullish() }),
  z.object({ viec: z.literal('rut') }),
  z.object({
    viec: z.literal('quyet'),
    dongY: z.boolean(),
    lyDo: z.string().trim().max(300).optional(),
  }),
  z.object({
    viec: z.literal('mo_lai'),
    lyDo: z.string().trim().min(5, 'Ghi lý do (ít nhất 5 ký tự)').max(300),
  }),
  z.object({ viec: z.literal('chi') }),
  z.object({
    viec: z.literal('them_khoan'),
    ds: z
      .array(
        z.object({
          employeeId: z.string().uuid(),
          loai: z.enum(['advance', 'bonus', 'back_pay', 'claw_back', 'deduction']),
          tien: z.number().int().min(1).max(10_000_000_000),
          ghiChu: z.string().trim().max(200).nullable(),
        }),
      )
      .min(1)
      .max(1000),
  }),
  z.object({ viec: z.literal('xoa_khoan'), id: z.string().uuid() }),
  // Công người không chấm công — Kế toán nhập (23/10/2026); cong null = về đủ lương tháng.
  z.object({
    viec: z.literal('nhap_cong'),
    ma: z.string().trim().min(1).max(40),
    cong: z.number().min(0).max(31).nullable(),
    tcGio: z.number().min(0).max(744).nullable(),
    ghiChu: z.string().trim().max(300).nullable().optional(),
  }),
])

/** Tab Cá nhân trên hồ sơ (0249): lưu một khối, hoặc xin số CCCD thật (ghi nhật ký). */
/** Hiện số CCCD thật trên hồ sơ (ghi nhật ký). Lưu cá nhân đi qua `thongTinSchema` (B4). */
export const caNhanSchema = z.object({ viec: z.literal('hien') })

/** Hợp đồng lao động trên hồ sơ (0250): thêm / sửa / huỷ (ghi nhầm, bắt lý do). */
const hdNhap = z.object({
  so: z.string().trim().max(60).nullable(),
  loai: z.enum(LOAI_HD),
  tuNgay: ngay,
  denNgay: ngay.nullable(),
  chucDanh: z.string().trim().max(80).nullable(),
  luong: z.number().min(0).max(10_000_000_000).nullable(),
  ghiChu: z.string().trim().max(300).nullable(),
  fileId: uuid.nullable(),
})
export const hopDongSchema = z.discriminatedUnion('viec', [
  z.object({ viec: z.literal('them'), hd: hdNhap }),
  z.object({ viec: z.literal('sua'), id: uuid, hd: hdNhap }),
  z.object({
    viec: z.literal('huy'),
    id: uuid,
    lyDo: z.string().trim().min(3, 'Ghi lý do huỷ (ít nhất 3 ký tự)').max(300),
  }),
])

/** Nạp hồ sơ nhân viên từ vùng dán Excel (B4): xem trước, hoặc ghi (kèm người đã chọn). */
export const napHoSoSchema = z.discriminatedUnion('viec', [
  z.object({
    viec: z.literal('xem'),
    text: z.string().max(2_000_000),
    ghiDe: z.boolean(),
    /** Người đã chọn cho dòng trùng tên / không thấy — để xem trước so đúng người. */
    chon: z.record(z.string().regex(/^\d+$/), uuid).optional(),
  }),
  z.object({
    viec: z.literal('ghi'),
    text: z.string().max(2_000_000),
    ghiDe: z.boolean(),
    chon: z.record(z.string().regex(/^\d+$/), uuid),
  }),
])

/**
 * Sửa trên bảng (Hồ sơ nhân viên B2): các ô đã đổi theo MÃ người. Giá trị đã chuẩn hoá ở bảng
 * nhưng server vẫn kiểm lại bằng chuanO của đường nạp — đây chỉ chặn hình dạng gói.
 */
export const suaBangSchema = z.object({
  dong: z
    .array(
      z.object({
        ma: z.string().trim().min(1).max(40),
        o: z.partialRecord(z.enum(COT_SUA), z.string().trim().min(1).max(300)),
      }),
    )
    .min(1, 'Chưa có ô nào đổi')
    .max(500),
})

/** Cột hr_employee_private sửa được trên trang Thông tin (viết tay — schema không kéo repo/db). */
const COT_CA_NHAN_SUA = [
  'birth_date',
  'gender',
  'nationality',
  'hometown',
  'education',
  'national_id',
  'id_issue_date',
  'id_issue_place',
  'permanent_address',
  'current_address',
  'phone',
  'emergency_name',
  'emergency_relation',
  'emergency_phone',
  'tax_code',
  'social_insurance_no',
] as const

/**
 * Lưu trang Thông tin hồ sơ một người (B4, bản vẽ 02/11/2026 mục D): chỉ ô đã đổi. Service
 * chuẩn hoá + kiểm CCCD / SĐT / MST / ngày như ô sửa cũ.
 */
export const thongTinSchema = z.object({
  cong_viec: z
    .object({
      full_name: hoTen,
      team: boPhan,
      job_title: chucDanh,
      shift_id: uuid,
      attendance_exempt: z.boolean(),
      hire_date: ngay.nullable(),
      note: ghiChu,
    })
    .partial()
    .optional(),
  ca_nhan: z
    .partialRecord(z.enum(COT_CA_NHAN_SUA), z.string().trim().max(300).nullable())
    .optional(),
})
