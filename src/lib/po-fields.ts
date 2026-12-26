import { laDvtKg } from './dvt-kg'
import { foamM3PerSheet, type PoTemplate } from './po-template'
import type { FormCol } from './po-form'

/**
 * KHAI BÁO Ô NHẬP CỦA DÒNG ĐƠN THEO MẪU — một nguồn cho cả form nhập lẫn phiếu in.
 *
 * Trước đây bộ cột nằm rải ba chỗ: `COLS` trong `PoLineTable` (nhãn + bề rộng),
 * một chuỗi nhánh `c.key === '…'` trong JSX của chính nó (kiểu ô), và
 * `columnsFor()` bên trang in. Thêm mẫu đơn thứ sáu phải sửa đủ ba nơi cộng với
 * `po-template.ts` — quên chỗ nào thì phiếu in thiếu cột mà không ai thấy.
 *
 * Ở đây khai một lần: mẫu nào có cột nào, cột đó là kiểu ô gì, ghi vào trường nào
 * của dòng. Bảng nhập map khai báo → 8 kiểu ô; phiếu in đọc cùng danh sách.
 */

/** Kiểu ô — phủ hết các mẫu đơn. */
export type PoFieldKind =
  | 'text' // chuỗi tự do: vật liệu, quy cách, kích thước, màu/bề mặt
  | 'number' // số gõ tay: SL đơn hàng, tồn, hao %, kg/m, dài cây…
  | 'calc' // hệ thống tự tính, nền xám, không gõ được: tổng kg
  | 'die' // ô chọn mã khuôn (tra kg/m theo khuôn)
  | 'openStyle' // cách mở thùng AD/MR/ĐK — đổi thì tính lại m²
  | 'inner' // ba ô D×R×C trong một ô — carton: lọt lòng; foam: quy cách D×R×Dày
  | 'area' // m²/thùng·m²/tấm: tự tính (carton) hoặc gõ tay (kính)
  | 'cartonBasis' // cơ sở tính tiền từng dòng — nhãn lấy từ `options` của mẫu
  | 'unit2' // 0182: MỘT ô "17.5 Lít" ghi cặp unit2_per_unit + unit2_label — quy đổi giá tổng quát
  | 'm3sheet' // 09/10/2026: m³ MỘT tấm xốp = D×R×Dày — chỉ đọc, như cột "m3/tấm" trên bảng NCC

export type PoField = {
  key: string
  label: string
  /** Class bề rộng cột trong bảng nhập. */
  width: string
  kind: PoFieldKind
  /** Trường của `Line` mà ô ghi vào — 'inner' ghi ba trường nên để trống. */
  field?: string
  align?: 'right'
  placeholder?: string
  /** Bước nhảy cho ô số. */
  step?: string
  max?: string
  /** Nhãn trên PHIẾU IN khi khác nhãn trong form (giấy in hẹp hơn). */
  printLabel?: string
  /**
   * Riêng kind 'cartonBasis': bộ lựa chọn của mẫu (ĐVT/m², ĐVT/m³…). `ctn` gọi là
   * "ĐVT" — giá theo ĐVT đặt của dòng. Từng gọi "thùng"/"tấm" nên đơn mua ván ép
   * ĐVT Tấm theo mẫu bao bì đọc thành "tính theo thùng" (PO-2026-0137, 06/10).
   */
  options?: { value: 'ctn' | 'm2' | 'm3' | 'kg'; label: string }[]
  /**
   * Có mặt trên PHIẾU IN nhưng KHÔNG bày ô nhập trong form.
   *
   * Dùng cho "Tồn kho": số tồn đã hiện sẵn dưới tên vật tư ở cột ghim trái
   * ("mã · ĐVT · tồn N"), thêm một ô nữa là nói hai lần cùng một số (phản hồi
   * 08/08/2026). Giá trị vẫn được điền ngầm lúc chọn vật tư (`newLine` chụp
   * `on_hand`) nên gợi ý "SL đặt = nhu cầu − tồn" và cột in không đổi.
   */
  editHidden?: boolean
  /**
   * Ô CHỈ Ở TRÌNH DUYỆT — `field` là khoá của dòng trên form nhưng không có cột DB
   * (vd "SL theo LSX" của mẫu mây, tính ngược từ SL đơn hàng ÷ Định mức). Không gửi
   * lên server; phiếu in tính lại bằng `poLsxQty`.
   */
  clientOnly?: boolean
  /**
   * Ô số HẸP (≤ 64px) — không tính vào trần 3 ô của lưới soạn đơn; đứng ngay sau
   * ô trước nó trên lưới (`splitLineFields`). Dùng cho ô đi đôi với ô bên cạnh
   * như Đm/sp cạnh SL đơn hàng.
   */
  compact?: boolean
}

const t = (
  key: string,
  label: string,
  width: string,
  field: string,
  placeholder?: string,
): PoField => ({ key, label, width, kind: 'text', field, placeholder })

const n = (
  key: string,
  label: string,
  width: string,
  field: string,
  step = '0.01',
  max?: string,
): PoField => ({ key, label, width, kind: 'number', field, align: 'right', step, max })

/**
 * Bộ cột riêng của từng mẫu — nằm GIỮA hai đầu cố định của hàng
 * (`# · Mã SP · Vật tư · … · SL đặt · Đơn giá · Thành tiền · Ghi chú`).
 * Mã SP và Ghi chú không khai ở đây vì mẫu nào cũng có và luôn đứng cố định.
 *
 * Nguồn: 8 file đơn thật của phòng Cung ứng — xem `po-template.ts` cho bảng đối
 * chiếu mẫu ↔ nhà cung cấp.
 *
 * "SL ĐƠN HÀNG" nuôi gợi ý "SL đặt = nhu cầu − tồn" — có ở phụ kiện, nhôm, bao bì
 * (inox/sắt và đơn giản không có: đơn thật của ba NCC inox chỉ ghi "Số lượng
 * (cây)", hàng đó đặt theo bảng cân từng lệnh chứ không trừ tồn).
 *
 * KHÔNG có cột "Tồn kho" riêng ở mẫu nhôm: tồn đã hiện sẵn ngay dưới tên vật tư
 * ở cột ghim trái ("mã · ĐVT · tồn N"), bày thêm một cột nữa là nói hai lần cùng
 * một số. Số tồn vẫn được điền ngầm vào dòng lúc chọn vật tư nên gợi ý vẫn trừ
 * tồn đúng — chỉ là không còn ô để gõ đè.
 */
/**
 * Ô "GIÁ THEO ĐV KHÁC" (0182) — cho mẫu KHÔNG có công thức riêng: sơn NCC chào
 * theo lít nhưng mua theo thùng, hoá chất kg/can, phụ kiện m/cuộn… Gõ "17.5
 * Lít" nghĩa là 1 ĐVT đặt = 17,5 lít và ĐƠN GIÁ nhập theo LÍT; bỏ trống thì
 * dòng tính SL × giá như cũ. Danh mục khai price_unit/unit2_factor thì tự điền.
 */
const UNIT2_FIELD: PoField = {
  key: 'unit2',
  label: 'Giá theo ĐV khác',
  printLabel: 'Quy đổi',
  width: 'w-[110px]',
  kind: 'unit2',
}

export const PO_FIELDS: Record<PoTemplate, PoField[]> = {
  accessory: [
    t('grade', 'Vật liệu', 'w-[110px]', 'material_grade', 'Sắt xi trắng…'),
    t('spec', 'Quy cách', 'w-[110px]', 'spec', '25×50×1li…'),
    n('demand', 'SL đơn hàng', 'w-[92px]', 'qty_demand'),
    // ĐỊNH MỨC / SP (26/09/2026) — cột có sẵn trên đơn giấy ("Đm /sp") và trong DB
    // (`dm_per_sp`), nhưng form không có ô gõ: chỉ chép từ lần đặt trước. Có Đm
    // thì SL đơn hàng là số SẢN PHẨM, gợi ý SL đặt = SL đơn hàng × Đm − tồn.
    { ...n('dm', 'Đm/sp', 'w-[64px]', 'dm_per_sp'), compact: true },
    // "Tồn kho" bỏ hẳn khỏi phiếu phụ kiện (user chốt 12/08/2026 khi duyệt cột
    // từng mẫu): tồn là số nội bộ, NCC chỉ cần SL đơn hàng để hiểu con số đặt.
    // `qty_on_hand` vẫn được chụp lúc chọn vật tư nên gợi ý "đặt = nhu cầu − tồn"
    // không đổi.
    UNIT2_FIELD,
  ],
  // Vải/da đặt theo MÉT: SL đơn hàng là số SẢN PHẨM, Đm/sp nhân ra mét cần đặt
  // (gợi ý SL đặt = SL đơn hàng × Đm). Cùng bộ ô với phụ kiện, khác điều khoản.
  fabric: [
    t('grade', 'Vật liệu', 'w-[130px]', 'material_grade', 'POLY CD 230GR (UKFR)…'),
    t('spec', 'Quy cách', 'w-[110px]', 'spec', 'Khổ 1,5m…'),
    n('demand', 'SL đơn hàng', 'w-[92px]', 'qty_demand'),
    { ...n('dm', 'Đm/sp', 'w-[64px]', 'dm_per_sp'), compact: true },
    UNIT2_FIELD,
  ],
  aluminium: [
    { key: 'die', label: 'Mã khuôn', width: 'w-[120px]', kind: 'die', field: 'die_code' },
    n('kgm', 'kg/m', 'w-[80px]', 'weight_per_m', '0.0001'),
    n('barlen', 'Dài cây (m)', 'w-[92px]', 'bar_length_m'),
    n('demand', 'SL đơn hàng', 'w-[84px]', 'qty_demand'),
    { key: 'kgtotal', label: 'Tổng kg', width: 'w-[92px]', kind: 'calc', align: 'right' },
  ],
  metal_kg: [
    t('grade', 'Vật liệu', 'w-[100px]', 'material_grade', 'Sắt xi trắng…'),
    t('dim', 'Kích thước', 'w-[130px]', 'dimension_text', 'Inox phi 15.9x1.5li'),
    t('finish', 'Màu / bề mặt', 'w-[100px]', 'finish', 'inox bóng'),
    n('kgunit', 'kg / đơn vị', 'w-[92px]', 'weight_per_unit', '0.0001'),
    { key: 'kgtotal', label: 'Tổng kg', width: 'w-[92px]', kind: 'calc', align: 'right' },
  ],
  carton: [
    {
      key: 'open',
      label: 'Cách mở',
      width: 'w-[74px]',
      kind: 'openStyle',
      field: 'open_style',
    },
    n('pcs', 'Pcs/thùng', 'w-[78px]', 'pcs_per_ctn', '1'),
    n('demand', 'SL đơn hàng', 'w-[84px]', 'qty_demand'),
    { ...n('onhand', 'Tồn kho', 'w-[74px]', 'qty_on_hand'), editHidden: true },
    // MỘT ô "900×605×115" chứ không phải ba ô số (08/08/2026) — xem InnerDimsCell.
    {
      key: 'inner',
      label: 'Lọt lòng D×R×C (mm)',
      width: 'w-[128px]',
      kind: 'inner',
      placeholder: '900×605×115',
    },
    {
      key: 'area',
      label: 'm² / thùng',
      printLabel: 'm²/thùng', // giấy in hẹp, bỏ khoảng trắng cho gọn cột
      width: 'w-[88px]',
      kind: 'area',
      field: 'area_m2',
      align: 'right',
      step: '0.0001',
    },
    // Bao bì thật báo giá THEO m² kèm "Bản in + công" rồi mới ra đơn giá/thùng
    // (= m² × giá/m² + bản in — đơn Hồng Đào Chu Lai, 0134). Hai ô dưới nuôi
    // gợi ý đơn giá/thùng trên form; tính tiền vẫn SL × đơn giá như cũ.
    n('giam2', 'Đơn giá/m²', 'w-[92px]', 'price_per_m2', '1'),
    n('banin', 'Bản in + công', 'w-[88px]', 'print_fee', '1'),
    {
      key: 'basis',
      label: 'Tính theo',
      width: 'w-[92px]',
      kind: 'cartonBasis',
      field: 'carton_basis',
      options: [
        { value: 'ctn', label: 'ĐVT' },
        { value: 'm2', label: 'm²' },
      ],
    },
  ],
  /*
   * 3 mẫu 08/08/2026 (đơn thật trên Drive Cung ứng) — tiền đều SL × đơn giá,
   * khác nhau ở cột phụ:
   *   rattan: đơn Vipora có cột "Định mức" (barem g/5m — vd "5m/g = 32-34g");
   *           ghi vào material_grade (đang trống ở nhóm này, nhãn theo mẫu).
   *   paint : đơn sơn không có cột phụ nào ngoài Ghi chú.
   *   foam  : quy cách cuộn/tấm ("8mm x 1.05m x 50m") nằm ngay trong tên/spec.
   */
  rattan: [
    // SL theo LSX × Định mức SP = SL đơn hàng (09/10/2026 — PO-2026-0154: 200 ghế ×
    // 5,1 kg = 1.020 kg); SL đặt là số đặt thật, dư ra. "SL theo LSX" không lưu —
    // tính ngược từ hai cột kia (xem `qty_lsx` ở po-line).
    { ...n('lsx', 'SL theo LSX', 'w-[92px]', 'qty_lsx'), clientOnly: true },
    { ...n('dm', 'Định mức SP', 'w-[80px]', 'dm_per_sp', '0.0001'), compact: true },
    n('demand', 'SL đơn hàng', 'w-[92px]', 'qty_demand'),
    t('spec', 'Quy cách', 'w-[120px]', 'spec', 'Mây dẹp 8mm…'),
    // Ô chữ "Định mức" cũ ("5m/g = 32-34g") giữ lại thành ô quy cách — phiếu in vẫn
    // ghi nhãn cũ để bộ cột NCC đang nhận không đổi.
    {
      ...t(
        'dinhmuc',
        'Quy cách định mức',
        'w-[130px]',
        'material_grade',
        '5m/g = 32-34g',
      ),
      printLabel: 'Định mức',
    },
    { ...n('onhand', 'Tồn kho', 'w-[78px]', 'qty_on_hand'), editHidden: true },
    UNIT2_FIELD,
  ],
  paint: [
    // Đơn sơn thật (Dosa/Việt Sapa/Đắc Vinh/TNP) nhận diện hàng bằng MÃ MÀU
    // của NCC (T67443C (C679-ASA)…) — khác mã vật tư trong danh mục kho.
    t('grade', 'Mã màu NCC', 'w-[130px]', 'material_grade', 'T67443C (C679-ASA)…'),
    n('demand', 'SL đơn hàng', 'w-[92px]', 'qty_demand'),
    { ...n('onhand', 'Tồn kho', 'w-[78px]', 'qty_on_hand'), editHidden: true },
    UNIT2_FIELD,
  ],
  chemical: [
    t('spec', 'Quy cách', 'w-[120px]', 'spec', '25kg/can…'),
    n('demand', 'SL đơn hàng', 'w-[92px]', 'qty_demand'),
    { ...n('onhand', 'Tồn kho', 'w-[78px]', 'qty_on_hand'), editHidden: true },
    UNIT2_FIELD,
  ],
  foam: [
    t('spec', 'Quy cách', 'w-[140px]', 'spec', '8mm x 1.05m x 50m…'),
    // m³/tấm (09/10/2026 — chị Nga đưa bảng NCC "Quy cách · m3/tấm · SL · Tổng m3 ·
    // Đơn giá"): đọc từ D×R×Dày, đứng ngay sau Quy cách để soi số NCC tính.
    {
      key: 'm3tam',
      label: 'm³/tấm',
      width: 'w-[68px]',
      kind: 'm3sheet',
      align: 'right',
      compact: true,
    },
    // Xốp TẤM theo KHỐI (0134 — DDH Tân Hoàng Long): D×R×Dày → m³/tấm, đơn
    // giá/m³, chốt "Tính theo m³" từng dòng. Mút cuộn để basis "tấm/cuộn" như cũ.
    {
      key: 'dims',
      label: 'D×R×Dày (mm)',
      width: 'w-[128px]',
      kind: 'inner',
      placeholder: '1520×920×10',
    },
    { key: 'm3total', label: 'Tổng m³', width: 'w-[88px]', kind: 'calc', align: 'right' },
    {
      key: 'basis',
      label: 'Tính theo',
      width: 'w-[96px]',
      kind: 'cartonBasis',
      field: 'carton_basis',
      options: [
        { value: 'ctn', label: 'ĐVT' },
        { value: 'm3', label: 'm³' },
      ],
    },
    n('demand', 'SL đơn hàng', 'w-[92px]', 'qty_demand'),
    // Đm/sp (09/10/2026 — chị Nga): xốp nệm ghế cũng đặt theo SỐ SẢN PHẨM × tấm/SP
    // như phụ kiện — có Đm thì gợi ý SL đặt = SL đơn hàng × Đm − tồn.
    { ...n('dm', 'Đm/sp', 'w-[64px]', 'dm_per_sp'), compact: true },
    { ...n('onhand', 'Tồn kho', 'w-[78px]', 'qty_on_hand'), editHidden: true },
  ],
  // Kính (0134 — DDH Mai Trang): loại kính + quy cách mm + m²/tấm; giá theo TẤM
  // hoặc theo m², chốt từng dòng như bao bì.
  glass: [
    t('loai', 'Loại kính', 'w-[130px]', 'material_grade', 'Kính trắng phun mờ, CL…'),
    t('quycach', 'Quy cách', 'w-[110px]', 'dimension_text', '605x539x5mm'),
    {
      key: 'm2tam',
      label: 'm² / tấm',
      printLabel: 'm²/tấm',
      width: 'w-[84px]',
      kind: 'area',
      field: 'area_m2',
      align: 'right',
      step: '0.0001',
    },
    { key: 'm2total', label: 'Tổng m²', width: 'w-[88px]', kind: 'calc', align: 'right' },
    {
      key: 'basis',
      label: 'Tính theo',
      width: 'w-[84px]',
      kind: 'cartonBasis',
      field: 'carton_basis',
      options: [
        { value: 'ctn', label: 'ĐVT' },
        { value: 'm2', label: 'm²' },
      ],
    },
  ],
  // Gỗ theo m³ (0134 — ĐH Minh Đạt/Thành Đạt/Đức Toàn): dòng là MÃ SẢN PHẨM
  // (dòng tự do), m³/SP × SL × đơn giá/m³ tinh; loại gỗ + màu + kế hoạch giao
  // THEO TỪNG DÒNG đúng cột đơn thật.
  wood: [
    // m³/SP có CỘT RIÊNG từ 0139 — trước mượn weight_per_unit của mẫu inox
    // (cùng ô, khác đơn vị: đổi mẫu là m³ bị đọc thành kg).
    n('m3sp', 'm³ / SP', 'w-[92px]', 'm3_per_unit', '0.00001'),
    { key: 'm3total', label: 'Tổng m³', width: 'w-[88px]', kind: 'calc', align: 'right' },
    t('loaigo', 'Loại gỗ', 'w-[120px]', 'material_grade', 'Acacia FSC 100%'),
    t('maugo', 'Màu gỗ', 'w-[90px]', 'finish', 'Màu 142'),
    // "KH giao hàng" theo dòng BỎ HẲN khỏi form (03/09/2026, user chốt): hẹn giao
    // đã có ở đầu đơn, cột này chỉ còn là chỗ chuỗi quy cách thùng carton chui
    // vào nhầm. Thay bằng QUY CÁCH — ô `spec` thật, tự đổ từ danh mục như mọi
    // mẫu khác, không phải cột mượn. 43 dòng gỗ cũ có ngày trong dimension_text
    // vẫn nằm nguyên trong DB, chỉ không còn ô trên form.
    t('spec', 'Quy cách', 'w-[130px]', 'spec', 'vd 1200×450×18 mm…'),
  ],
  /*
   * MRO (10/08/2026). KHÔNG có "SL đơn hàng · Tồn kho": hàng bảo trì mua lẻ
   * theo nhu cầu hỏng hóc, không có định mức/sp để trừ tồn ra số cần đặt.
   *
   * Bốn cột riêng dùng lại cột DB sẵn có thay vì thêm cột mới — cùng cách mẫu
   * sơn mượn `material_grade` làm "Mã màu NCC" và mẫu mây mượn nó làm "Định
   * mức". Nhãn khác nhau theo mẫu, còn chỗ chứa thì dùng chung.
   */
  mro: [
    t('model', 'Model / Mã hãng', 'w-[130px]', 'material_grade', 'SKF 6204-2RS…'),
    t('spec', 'Quy cách', 'w-[110px]', 'spec', 'Φ20×47×14…'),
    t('dungcho', 'Dùng cho máy / vị trí', 'w-[130px]', 'dimension_text', 'Máy dập 8T…'),
    // Bảo hành có CỘT RIÊNG từ 0139 — trước mượn finish (màu/bề mặt).
    t('baohanh', 'Bảo hành', 'w-[90px]', 'warranty_text', '12 tháng'),
    UNIT2_FIELD,
  ],
  /*
   * TEM NHÃN (12/10/2026) — bộ cột user chốt: Chất liệu · Kích thước · Kiểu in /
   * gia công · SL đơn hàng · Đm/sp. Kiểu in có CỘT RIÊNG `print_spec` (0233),
   * không mượn `finish`. Lưới soạn đơn giữ 3 ô đầu; SL đơn hàng + Đm/sp xuống
   * khay chi tiết dòng — phiếu in vẫn đủ cả năm cột (`PO_PRINT_ORDER`).
   */
  label: [
    t('grade', 'Chất liệu', 'w-[110px]', 'material_grade', 'Decal 80gr…'),
    t('spec', 'Kích thước', 'w-[100px]', 'spec', '19.5x7.5cm'),
    t(
      'inan',
      'Kiểu in / gia công',
      'w-[170px]',
      'print_spec',
      'Offset 4 màu 2 mặt, cán mờ…',
    ),
    n('demand', 'SL đơn hàng', 'w-[92px]', 'qty_demand'),
    { ...n('dm', 'Đm/sp', 'w-[64px]', 'dm_per_sp'), compact: true },
  ],
  // Gia công ngoài (29/10/2026): bộ cột y tờ Phương Vy "1/2026-HG/PV" — Chất liệu
  // (ruột "Mouse D20/70 Gòn R110"), Quy cách, SL đơn hàng × Đm/sp. Công theo kg
  // (hàn sắt kg/bộ × giá/kg) đi ô "Giá theo ĐV khác".
  outsourcing: [
    t('grade', 'Chất liệu', 'w-[130px]', 'material_grade', 'Mouse D20/70 Gòn R110…'),
    t('spec', 'Quy cách', 'w-[110px]', 'spec', '490/450x520x50…'),
    n('demand', 'SL đơn hàng', 'w-[92px]', 'qty_demand'),
    { ...n('dm', 'Đm/sp', 'w-[64px]', 'dm_per_sp'), compact: true },
    UNIT2_FIELD,
  ],
  simple: [t('spec', 'Quy cách', 'w-[140px]', 'spec', '25×50×1li…'), UNIT2_FIELD],
}

/**
 * THỨ TỰ CỘT TRÊN PHIẾU IN gửi NCC — KHÔNG giống form nhập.
 *
 * Trên giấy, cột số lượng chen vào GIỮA phần thông số chứ không dồn về cuối:
 * đơn nhôm là `… dài cây · SỐ CÂY · cây dư · tổng kg`, đơn bao bì là
 * `… pcs/thùng · SỐ THÙNG · lọt lòng`. Cột kỹ thuật là mẫu NCC đang ký nên giữ
 * nguyên từng vị trí; đảo cột là họ phải dò lại.
 *
 * KHUNG CHUẨN 08/2026, chỉnh 12/08/2026 theo form mẫu mới: mọi mẫu mở đầu bằng
 * `STT · Tên SP/vật tư`. LSX và Đơn hàng KHÔNG là cột trong bảng kê — chúng nằm
 * ở KHUNG GÓC PHẢI đầu phiếu (Số ĐH · Theo HD số · LSX · Đơn hàng, xem
 * `PrintMeta refsBoxed`). Cột "Mã sản phẩm" (mã vật tư danh mục) cũng bỏ khỏi
 * mọi mẫu — NCC nhận diện hàng bằng tên + cột riêng của mẫu (mã khuôn, mã màu,
 * quy cách…), mã nội bộ chỉ làm phiếu chật thêm.
 * Riêng mẫu ít cột (đơn giản — sơn/hoá chất dùng) thêm `Ngày đặt hàng · Thời
 * gian giao hàng` đúng ảnh chuẩn; các mẫu kỹ thuật nhiều cột không nhét thêm
 * được trong khổ giấy — hai ngày đó vẫn nằm ở đầu phiếu.
 *
 * ĐVT: mọi mẫu đều có, và luôn đứng NGAY TRƯỚC cột số lượng (10/08/2026 — trước
 * đó bao bì thiếu hẳn cột này còn phụ kiện in nó sau cột SL). `po-fields.test.ts`
 * khoá quy tắc lại; đơn vị của hàng là thứ NCC đọc cùng lúc với con số.
 *
 * Token `@…` là cột cố định do trang in tự dựng (STT, tên hàng, đơn giá, thành
 * tiền…), còn lại là `key` trong `PO_FIELDS` của mẫu đó.
 * Hao hụt đã BỎ HẲN: không phải cột nhập, không in cho NCC, và cũng không còn
 * cộng vào SL gợi ý (xem `suggestOrderQty`).
 */
export const PO_PRINT_ORDER: Record<PoTemplate, string[]> = {
  accessory: [
    '@stt',
    '@name',
    'grade',
    'spec',
    'demand',
    'dm',
    // ĐVT đứng TRƯỚC cột số lượng như tám mẫu còn lại (10/08/2026). Trước đây
    // riêng mẫu này in sau, nên NCC nhận hai kiểu bố cục từ cùng một công ty.
    '@unit',
    '@qty',
    '@price',
    '@amount',
    '@note',
  ],
  fabric: [
    '@stt',
    '@name',
    'grade',
    'spec',
    'demand',
    'dm',
    '@unit',
    '@qty',
    '@price',
    '@amount',
    '@note',
  ],
  aluminium: [
    '@stt',
    '@name',
    'die',
    'kgm',
    'barlen',
    // ĐVT có ở MỌI sheet nhôm của form đặt hàng mới (Tiến Đạt, Việt ECO, Việt Ý,
    // Cát Tường, Taiwan, Sơn Thịnh) — nằm ngay trước cột số lượng. Thiếu nó thì
    // phiếu nhôm là mẫu duy nhất không nói đặt theo cây hay theo tấm.
    '@unit',
    '@qty',
    'kgtotal',
    '@price',
    '@amount',
    '@note',
  ],
  metal_kg: [
    '@stt',
    '@name',
    'grade',
    'dim',
    'finish',
    '@unit',
    '@qty',
    'kgunit',
    'kgtotal',
    '@price',
    '@amount',
    '@note',
  ],
  carton: [
    '@stt',
    '@name',
    'open',
    'pcs',
    // Bao bì TỪNG là mẫu duy nhất không in ĐVT, với lý do "bao bì luôn là thùng".
    // Không đúng với danh mục: nhóm bao bì có 24 đơn vị khác nhau (Tấm, Kg, Cuộn,
    // M², Tờ…) và chỉ 259/942 mã là Thùng — phần lớn đơn in ra không nói đang
    // đặt theo gì (10/08/2026).
    '@unit',
    '@qty',
    'inner',
    'area',
    // Đơn bao bì thật in CẢ giá/m² + bản in trước đơn giá/thùng (0134 — Hồng
    // Đào Chu Lai) để NCC đối chiếu được công thức của chính họ.
    'giam2',
    'banin',
    '@price',
    '@amount',
    '@note',
  ],
  // Mây theo form Vipora: … Mã số · ĐVT · SL · giá · tiền · ĐỊNH MỨC · ghi chú.
  // 09/10/2026 (PO-2026-0154): in cả SL theo LSX · Định mức SP · SL đơn hàng trước
  // SL đặt — NCC đọc được vì sao đặt từng ấy kg (200 ghế × 5,9 = 1.180).
  rattan: [
    '@stt',
    // Mã hàng của NCC (S.H.T đặt theo mã SHT 96/97 — mã vật tư đã đổi theo, 09/10/2026).
    '@code',
    '@name',
    'spec',
    'lsx',
    'dm',
    'demand',
    '@unit',
    '@qty',
    '@price',
    '@amount',
    // Cột "Định mức" chữ (barem g/5m) BỎ khỏi phiếu 09/10/2026 — đứng cạnh "Định mức SP"
    // thành hai cột cùng tên; ô vẫn còn trên form ("Quy cách định mức").
    '@note',
  ],
  // Sơn theo form Dosa/Việt Sapa: mã màu NCC đứng cạnh tên. Hai cột "Ngày đặt ·
  // Thời gian giao" BỎ 12/08/2026 (duyệt cột từng mẫu) — hai ngày đã nằm ở đầu
  // phiếu, lặp xuống từng dòng chỉ tốn bề ngang.
  paint: ['@stt', '@name', 'grade', '@unit', '@qty', '@price', '@amount', '@note'],
  // Hoá chất theo form Kiệm Tâm: tên vật tư + quy cách can/bao, không màu mè.
  chemical: ['@stt', '@name', 'spec', '@unit', '@qty', '@price', '@amount', '@note'],
  // Xốp: phiếu in CHỈ giữ Quy cách (user chốt 12/08/2026) — D×R×Dày và Tổng m³
  // vẫn là ô trên form để tính m³/gợi ý giá, nhưng không in cho NCC.
  // 09/10/2026: thêm m³/tấm + Tổng m³ — đúng bộ cột bảng NCC xốp gửi (Quy cách ·
  // m3/tấm · SL · Tổng m3 · Đơn giá · Thành tiền), thay chốt 12/08 "chỉ in Quy cách".
  foam: [
    '@stt',
    '@name',
    'spec',
    'm3tam',
    '@unit',
    '@qty',
    'm3total',
    '@price',
    '@amount',
    '@note',
  ],
  // Kính theo form Mai Trang: Loại kính · Quy cách · ĐVT · SL · m²/tấm. "Tổng m²"
  // bỏ khỏi phiếu in 12/08/2026 (duyệt cột từng mẫu) — vẫn tự tính trên form.
  glass: [
    '@stt',
    '@name',
    'loai',
    'quycach',
    '@unit',
    '@qty',
    'm2tam',
    '@price',
    '@amount',
    '@note',
  ],
  // Gỗ theo form Minh Đạt: m³/SP (KL gỗ) · giá/m³ · thành tiền · loại gỗ · màu ·
  // kế hoạch giao từng dòng.
  // "KH giao hàng" theo dòng BỎ khỏi phiếu 12/08/2026 và khỏi cả form 03/09 —
  // hẹn giao dùng chung đầu phiếu. Cột Quy cách mới của form KHÔNG in: bộ cột
  // NCC đang ký giữ nguyên, muốn in thì thêm 'spec' vào đây + sửa test khoá.
  wood: [
    '@stt',
    '@name',
    // Quy cách (03/09/2026) thay cho "KH giao hàng" cũ — kích thước tấm/thanh
    // là thứ NCC gỗ cần đọc ngay cạnh tên; hẹn giao đã có ở đầu phiếu.
    'spec',
    '@unit',
    '@qty',
    'm3sp',
    'm3total',
    '@price',
    '@amount',
    'loaigo',
    'maugo',
    '@note',
  ],
  // MRO: model đứng cạnh tên (NCC dò theo mã hãng), "dùng cho máy" giữ trên
  // giấy để sau này đối chiếu chi phí bảo trì theo thiết bị; bảo hành là điều
  // khoản nên đứng sau tiền, giống cách mẫu mây đặt "Định mức".
  mro: [
    '@stt',
    '@name',
    'model',
    'spec',
    'dungcho',
    '@unit',
    '@qty',
    '@price',
    '@amount',
    'baohanh',
    '@note',
  ],
  // Tem nhãn: thông số in đứng cạnh tên, SL đơn hàng · Đm/sp ngay trước ĐVT như
  // mẫu phụ kiện (tờ PQ, PO-2026-0123) — NCC đọc được vì sao đặt từng ấy nhãn.
  label: [
    '@stt',
    '@name',
    'grade',
    'spec',
    'inan',
    'demand',
    'dm',
    '@unit',
    '@qty',
    '@price',
    '@amount',
    '@note',
  ],
  // "Ngày đặt · Thời gian giao" bỏ 12/08/2026 cùng nhịp với mẫu sơn — hai ngày
  // nằm ở đầu phiếu, 12 mẫu không còn mẫu nào lặp ngày xuống dòng.
  outsourcing: [
    '@stt',
    '@name',
    'grade',
    'spec',
    'demand',
    'dm',
    '@unit',
    '@qty',
    '@price',
    '@amount',
    '@note',
  ],
  simple: ['@stt', '@name', 'spec', '@unit', '@qty', '@price', '@amount', '@note'],
}

/** Dòng tối thiểu để đọc chữ một cột in — thêm hai trường của nhánh 'dim'. */
export type PoPrintTextLine = PoFieldLine & {
  spec?: string | null
  dimension_text?: string | null
}

/** Chữ in của một cột khai báo — 'dim' (inox/sắt) chưa nhập thì lấy tạm quy cách chung. */
export function poPrintFieldText(f: PoField, l: PoPrintTextLine): string {
  return f.key === 'dim' ? (l.dimension_text ?? l.spec ?? '') : poFieldText(f, l)
}

/**
 * CỘT TRẮNG KHÔNG IN (12/10/2026, phòng Cung ứng: "nhiều đơn phải để quá nhiều ô
 * trống"). Đo 142 đơn thật: Mã khuôn trống ở 10/10 đơn nhôm, Vật liệu 15/15 đơn
 * inox/sắt, Bản in + công 9/9 đơn bao bì, Quy cách 18/19 đơn gỗ — tờ gửi NCC kẻ
 * cả cột trắng nguyên.
 *
 * Cột khai báo của mẫu TRỐNG Ở MỌI DÒNG của đơn thì bỏ; cột cố định (`@…`: STT,
 * tên, ĐVT, SL, giá, tiền, ghi chú) luôn giữ. Cột còn lại GIỮ THỨ TỰ của
 * `PO_PRINT_ORDER` — NCC không phải dò lại bố cục. Một hàm cho phiếu in, Excel
 * và màn ký (`po-approval-cols`) để ba nơi không lệch nhau.
 */
export function poPrintKeys(
  t: PoTemplate,
  lines: readonly PoPrintTextLine[],
  /** Bộ cột của mẫu gắn trên đơn (0333); trống = bộ cột gốc. */
  cot?: readonly FormCol[] | null,
): string[] {
  return (cot?.map((c) => c.key) ?? PO_PRINT_ORDER[t]).filter((key) => {
    if (key.startsWith('@')) return true
    const f = poField(t, key, cot)
    return !!f && lines.some((l) => poPrintFieldText(f, l) !== '')
  })
}

/** Nhãn cột số lượng trên phiếu in — mỗi mẫu gọi một kiểu theo đơn vị mua. */
export const PO_PRINT_QTY_LABEL: Record<PoTemplate, string> = {
  accessory: 'SL đặt',
  fabric: 'SL đặt',
  // "Số cây" → "Số lượng" (user chốt 12/08/2026 khi duyệt cột từng mẫu) — đồng
  // bộ nhãn với các mẫu khác; đơn vị cây đã nói ở cột ĐVT đứng ngay trước.
  aluminium: 'Số lượng',
  metal_kg: 'Số lượng',
  // "Số thùng" → "Số lượng" (12/08/2026) — bao bì có 24 ĐVT (Tấm/Cuộn/Kg…),
  // đơn vị thật nói ở cột ĐVT ngay trước.
  carton: 'Số lượng',
  // Đứng cạnh "SL đơn hàng" (09/10/2026) — gọi "Số lượng" thì hai cột cùng nghĩa.
  rattan: 'SL đặt',
  paint: 'Số lượng',
  chemical: 'Số lượng',
  foam: 'Số lượng',
  glass: 'Số lượng',
  wood: 'Số lượng',
  mro: 'Số lượng',
  // Đứng cạnh "SL đơn hàng" như phụ kiện/mây.
  label: 'SL đặt',
  outsourcing: 'SL đặt',
  simple: 'Số lượng',
}

/**
 * Hậu tố ĐƠN GIÁ trên phiếu in/Excel cho các mẫu chốt CƠ SỞ TÍNH TIỀN từng dòng
 * — NCC phải thấy "70.681/thùng" hay "18.770/m²" mới đối chiếu được báo giá của
 * chính họ. Mẫu tính theo đơn vị cố định (nhôm, inox, gỗ) dùng nhãn cột
 * "Đơn giá (VND/kg)" sẵn có, không đi qua đây.
 *
 * CƠ SỞ `ctn` = GIÁ THEO ĐVT ĐẶT của dòng, không phải "theo thùng" (06/10/2026).
 * Bản cũ in cứng "/thùng" (bao bì) và "/tấm" (kính): PO-2026-0137 mua ván ép
 * lót thùng, ĐVT Tấm, in ra "46.000/thùng" — NCC đọc sai giá. Đo lúc vá: 72/93
 * dòng bao bì cơ sở `ctn` có ĐVT khác Thùng (Cái, Tấm, Thanh, Thẻ, Quyển). Nay
 * hậu tố lấy đúng ĐVT dòng; chỉ khi dòng không có ĐVT mới lùi về chữ cũ.
 */
export function poPriceSuffix(
  t: PoTemplate,
  basis: string | null | undefined,
  /** ĐVT đặt của dòng ("Tấm", "Cái"…) — hậu tố khi tính theo ĐVT. */
  unit?: string | null,
): string {
  const perUnit = (fallback: string) => {
    const u = unit?.trim().toLowerCase()
    return u ? `/${u}` : fallback
  }
  switch (t) {
    case 'carton':
      return basis === 'm2' ? '/m²' : perUnit('/thùng')
    case 'glass':
      return basis === 'm2' ? '/m²' : perUnit('/tấm')
    case 'foam':
      return basis === 'm3' ? '/m³' : ''
    default:
      return ''
  }
}

/** Mẫu có hậu tố đơn giá theo dòng — phiếu in/Excel rẽ nhánh qua `poPriceSuffix`. */
export const PO_PRICE_SUFFIX_TEMPLATES: readonly PoTemplate[] = [
  'carton',
  'glass',
  'foam',
]

/**
 * ĐƠN VỊ CỦA ĐƠN GIÁ xuống TỪNG Ô — cho mẫu tính tiền theo khối lượng (nhôm,
 * inox/sắt: `priceUnit` 'kg').
 *
 * Nhãn cột "Đơn giá (VND/kg)" chỉ đúng khi MỌI dòng tính theo kg. Dòng chọn giá
 * theo ĐVT (price_basis 'unit' — Thép Visa báo 106.500 đ/CÂY, PO-2026-0073/0116)
 * mà vẫn đứng dưới nhãn đó thì NCC đọc thành 106.500 đ/kg. Có ít nhất một dòng
 * như vậy thì trả hàm hậu tố ("/kg", "/cây") để phiếu in/Excel đưa đơn vị vào
 * từng ô; không thì null — nhãn cột giữ nguyên, phiếu các đơn cũ không đổi chữ nào.
 */
export function poPriceUnitPerLine(
  priceUnit: string | null,
  lines: readonly { price_basis: string | null | undefined }[],
):
  | ((l: {
      price_basis: string | null | undefined
      material_unit: string | null | undefined
    }) => string)
  | null {
  if (!priceUnit || lines.every((l) => l.price_basis === 'unit2')) return null
  return (l) => {
    if (l.price_basis === 'unit2') return `/${priceUnit}`
    const u = (l.material_unit ?? '').trim().toLowerCase()
    return u ? `/${u}` : ''
  }
}

/** Tra khai báo một cột theo key, trong phạm vi mẫu đơn. */
export function poField(
  template: PoTemplate,
  key: string,
  /** Bộ cột đang gắn — nơi duy nhất biết tên và kiểu của cột phòng tự tạo. */
  cot?: readonly FormCol[] | null,
): PoField | undefined {
  if (laCotTuTao(key)) {
    const c = cot?.find((x) => x.key === key)
    return c && truongTuTao(c)
  }
  return (
    PO_FIELDS[template].find((f) => f.key === key) ??
    PO_EXTRA_FIELDS.find((f) => f.key === key)
  )
}

/**
 * CỘT PHÒNG TỰ TẠO (0334): khoá `u_…`, giá trị nằm trong `extra` của dòng đơn. Chỉ để
 * ghi và in — không hàm tính tiền nào đọc `extra`.
 */
export type OTuTao = Record<string, string | number>
export const COT_TU_TAO_RE = /^u_[a-z0-9]{4,16}$/
export const laCotTuTao = (key: string): boolean => COT_TU_TAO_RE.test(key)

const truongTuTao = (c: FormCol): PoField => ({
  key: c.key,
  label: c.label?.trim() || 'Cột mới',
  width: 'w-[110px]',
  kind: c.kind === 'number' ? 'number' : 'text',
  ...(c.kind === 'number' ? { align: 'right' as const } : {}),
})

/** Giá trị thô của một ô — cột tự tạo đọc `extra`, cột còn lại đọc trường của dòng. */
export function giaTriO(f: { key?: string; field?: string }, l: object): unknown {
  const r = l as Record<string, unknown>
  if (f.key && laCotTuTao(f.key)) {
    const v = (r.extra as OTuTao | null | undefined)?.[f.key]
    return v === '' ? null : v
  }
  return f.field ? r[f.field] : null
}

/** `extra` để lưu: chỉ khoá còn trong mẫu và có dữ liệu; không còn gì thì null. */
export function gonOTuTao(
  extra: OTuTao | null | undefined,
  cot: readonly FormCol[] | null | undefined,
): OTuTao | null {
  const out: OTuTao = {}
  for (const { key } of cot ?? []) {
    if (!laCotTuTao(key)) continue
    const v = extra?.[key]
    const s = typeof v === 'string' ? v.trim() : v
    if (s != null && s !== '') out[key] = s
  }
  return Object.keys(out).length > 0 ? out : null
}

/**
 * CỘT CHUNG thêm được vào MỌI mẫu (mẫu tự sửa, 0333) — ô dữ liệu đã có sẵn trên dòng
 * đơn. Khoá `x_…` để không lẫn với cột riêng của mẫu. Không có Đm/sp: mẫu nào khai
 * `dm` mới nhân định mức vào gợi ý SL đặt, bày ở mẫu khác là ô gõ mà không tính.
 */
export const PO_EXTRA_FIELDS: readonly PoField[] = [
  t('x_masp', 'Mã sản phẩm', 'w-[110px]', 'product_code'),
  t('x_chatlieu', 'Chất liệu', 'w-[110px]', 'material_grade'),
  t('x_quycach', 'Quy cách', 'w-[110px]', 'spec'),
  t('x_kichthuoc', 'Kích thước', 'w-[110px]', 'dimension_text'),
  t('x_mau', 'Màu / bề mặt', 'w-[100px]', 'finish'),
  t('x_kieuin', 'Kiểu in / gia công', 'w-[130px]', 'print_spec'),
  t('x_baohanh', 'Bảo hành', 'w-[90px]', 'warranty_text'),
  n('x_sldon', 'SL đơn hàng', 'w-[92px]', 'qty_demand'),
]

/**
 * BẢNG TRA "CỘT MƯỢN" — một cột DB của dòng đơn mang nghĩa KHÁC NHAU theo mẫu.
 *
 * Đây là nợ thiết kế có chủ đích (thêm cột DB tốn migration nên các đợt
 * 0122→0137 tái dùng cột trống của mẫu khác) — bảng này là chỗ DUY NHẤT ghi
 * nghĩa thật của từng cột theo mẫu, để: (a) ai đọc code/viết báo cáo biết
 * `material_grade` của đơn sơn là mã màu chứ không phải vật liệu; (b) đợt 3 kế
 * hoạch cải thiện (docs/vat-tu-ke-hoach-cai-thien-thiet-ke.md) biết chỗ nào
 * phải trả nợ trước.
 *
 * `po-fields.test.ts` đối chiếu bảng này với PO_FIELDS — thêm/đổi nghĩa một cột
 * mượn mà quên cập nhật bảng là test đỏ.
 *
 * Hai ca SỐ đổi đơn vị theo mẫu ĐÃ TRẢ NỢ ở 0139 (đợt 3): gỗ m³/SP →
 * `m3_per_unit`, mro bảo hành → `warranty_text` — `weight_per_unit` nay chỉ còn
 * nghĩa kg/đơn vị, `finish` chỉ còn màu/bề mặt. Các ca text còn lại chấp nhận
 * mượn tiếp. Từ nay KHÔNG mượn thêm: mẫu mới cần trường mới thì thêm cột DB
 * đúng nghĩa.
 */
export const PO_SHARED_FIELD_MEANING: Record<
  string,
  Partial<Record<PoTemplate, string>>
> = {
  material_grade: {
    accessory: 'Vật liệu',
    fabric: 'Vật liệu',
    metal_kg: 'Vật liệu',
    rattan: 'Quy cách định mức',
    paint: 'Mã màu NCC',
    glass: 'Loại kính',
    wood: 'Loại gỗ',
    mro: 'Model / Mã hãng',
    label: 'Chất liệu',
    outsourcing: 'Chất liệu',
  },
  dimension_text: {
    metal_kg: 'Kích thước',
    glass: 'Quy cách',
    mro: 'Dùng cho máy / vị trí',
  },
  finish: {
    metal_kg: 'Màu / bề mặt',
    wood: 'Màu gỗ',
  },
}

/**
 * CỘT MƯỢN NÀO ĐƯỢC ĐỔ SỐ DANH MỤC / LẦN ĐẶT TRƯỚC VÀO (03/09/2026).
 *
 * Lỗi thật: thêm thùng carton BB-0025 (quy cách "950×620×135 mm") vào đơn GỖ
 * thì chuỗi đó chui vào cột "KH GIAO HÀNG" — vì cột ấy mượn `dimension_text`,
 * mà `newLine` đổ `spec` danh mục vào `dimension_text` cho MỌI mẫu. Cùng
 * lỗi ở MRO ("Dùng cho máy / vị trí" nhận quy cách), mây ("Định mức" nhận vật
 * liệu), sơn/MRO ("Mã màu NCC" / "Model" nhận vật liệu).
 *
 * Bảng `PO_SHARED_FIELD_MEANING` đã nói mỗi cột mượn NGHĨA LÀ GÌ ở từng mẫu;
 * bảng này nói tiếp: nghĩa đó có TRÙNG với nghĩa trong danh mục vật tư không
 * (material_grade = "vật liệu / màu" 0124, dimension_text = quy cách/kích
 * thước, finish = màu / bề mặt). Trùng thì điền sẵn cho đỡ gõ; khác thì để
 * TRỐNG — một ô trống người ta sẽ điền, một ô sai người ta ký luôn.
 *
 * Mẫu không có ô nhập cho cột đó cũng KHÔNG điền: giá trị vô hình hôm nay sẽ
 * lộ ra dưới nhãn khác khi đổi mẫu. `po-fields.test.ts` khoá hai bảng phủ
 * đúng cùng một tập (cột, mẫu).
 */
export const PO_SHARED_FIELD_PREFILL: Record<
  string,
  Partial<Record<PoTemplate, boolean>>
> = {
  material_grade: {
    accessory: true,
    fabric: true, // "Vật liệu" — POLY CD 230GR, đúng nghĩa vật liệu của danh mục
    metal_kg: true,
    rattan: false, // "Định mức" — barem g/5m, không phải vật liệu
    paint: true, // "Mã màu NCC" — danh mục khai "vật liệu / MÀU", cùng nghĩa
    glass: true,
    wood: true,
    mro: false, // "Model / Mã hãng"
    label: true, // "Chất liệu" — giấy/decal, đúng nghĩa "vật liệu" của danh mục
    outsourcing: true, // "Chất liệu" — ruột mút/gòn, đúng nghĩa vật liệu của danh mục
  },
  dimension_text: {
    metal_kg: true,
    glass: true,
    mro: false, // "Dùng cho máy / vị trí"
  },
  finish: {
    metal_kg: true,
    wood: true,
  },
}

/** Ô mượn ở mẫu này có nhận số danh mục / lần đặt trước không. */
export function prefillsFromCatalog(t: PoTemplate, field: string): boolean {
  return PO_SHARED_FIELD_PREFILL[field]?.[t] ?? false
}

/** Dòng đơn ở dạng tối thiểu để đọc giá trị một cột khai báo. */
export type PoFieldLine = {
  qty2?: number | null
  unit2?: string | null
  unit2_per_unit?: number | null
  material_unit: string
  inner_l_mm?: number | null
  inner_w_mm?: number | null
  inner_h_mm?: number | null
  /** SL đặt — để tính Tổng m³ xốp khi dòng theo tấm (đơn không lưu qty2). */
  qty_ordered?: number | null
  /** Mẫu mây: SL theo LSX = SL đơn hàng ÷ Định mức SP (`poLsxQty`). */
  qty_demand?: number | null
  dm_per_sp?: number | null
}

/** SL theo LSX của mẫu mây — không lưu DB, tính ngược SL đơn hàng ÷ Định mức SP. */
export function poLsxQty(
  l: Pick<PoFieldLine, 'qty_demand' | 'dm_per_sp'>,
): number | null {
  const d = Number(l.qty_demand)
  const m = Number(l.dm_per_sp)
  if (l.qty_demand == null || !(m > 0)) return null
  return Math.round((d / m) * 1000) / 1000
}

/**
 * SỐ KIỂU VN, GIỮ TỚI 6 SỐ LẺ — cho ô thông số của dòng đơn (m³/SP, kg/m, m²…).
 *
 * `toLocaleString('vi-VN')` trơn chỉ giữ 3 số lẻ: m³/SP 0,000487 của tay vịn gỗ
 * (PO-2026-0177, 12/10/2026) hiện thành "0" trên màn đơn, phiếu in lẫn màn ký —
 * trong khi tiền vẫn tính đúng 0,753876 m³. 6 lẻ = cùng độ chính xác mọi tổng m³
 * đang làm tròn (`round6`, po-template). Số nguyên và số ít lẻ in y như cũ.
 */
export const fmtSoVn = (n: number | null | undefined) =>
  n == null ? '' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 6 })

const fmtVi = fmtSoVn

/**
 * CHỮ của một ô khai báo trên một dòng đơn — '' khi trống, KHÔNG trả '0'.
 *
 * Một hàm cho phiếu in gửi NCC lẫn màn ký của Giám đốc (07/10/2026): người ký
 * phải thấy đúng chữ NCC sẽ nhận, hai bản dựng riêng thì sớm muộn lệch nhau.
 */
export function poFieldText(f: PoField, l: PoFieldLine): string {
  const v = giaTriO(f, l)
  switch (f.kind) {
    case 'text':
    case 'die':
    case 'openStyle':
      return (v as string | null) ?? ''
    case 'number':
    case 'area':
      if (f.field === 'qty_lsx') return fmtVi(poLsxQty(l))
      return fmtVi(v as number | null)
    case 'calc': {
      // Xốp tính tiền theo TẤM thì đơn không lưu tổng quy đổi — Tổng m³ trên phiếu
      // vẫn phải có (bảng NCC luôn ghi): SL × m³/tấm (09/10/2026).
      if (l.qty2 == null && f.key === 'm3total') {
        const m3 = foamM3PerSheet(l.inner_l_mm, l.inner_w_mm, l.inner_h_mm)
        const q = Number(l.qty_ordered) || 0
        if (m3 != null && q > 0) return fmtVi(Math.round(m3 * q * 1e6) / 1e6)
      }
      // Dòng ĐVT Kg của mẫu nhôm / sắt: Tổng kg = SL đặt (không barem).
      if (l.qty2 == null && f.key === 'kgtotal' && laDvtKg(l.material_unit)) {
        return fmtVi(Number(l.qty_ordered) || null)
      }
      return fmtVi(l.qty2)
    }
    case 'unit2':
      // "17,5 Lít/Thùng". 02/09: user quyết KHÔNG in cột này — PO_PRINT_ORDER
      // không mẫu nào còn khai 'unit2' nên case này đang là đường chờ; giữ lại
      // để lúc muốn in chỉ cần thêm key vào order, không phải dựng lại cell.
      return l.unit2_per_unit != null && l.unit2
        ? `${fmtVi(l.unit2_per_unit)} ${l.unit2}/${l.material_unit}`
        : ''
    case 'inner':
      return l.inner_l_mm && l.inner_w_mm && l.inner_h_mm
        ? `${fmtVi(l.inner_l_mm)}×${fmtVi(l.inner_w_mm)}×${fmtVi(l.inner_h_mm)}`
        : ''
    case 'm3sheet': {
      const m3 = foamM3PerSheet(l.inner_l_mm, l.inner_w_mm, l.inner_h_mm)
      return m3 == null ? '' : m3.toLocaleString('vi-VN', { maximumFractionDigits: 6 })
    }
    default:
      return ''
  }
}
