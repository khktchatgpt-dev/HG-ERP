import { PASTE_ROLE_LABEL, type PasteRole } from './po-paste'
import { PO_TEMPLATE_META, type PoTemplate } from './po-template'

/**
 * FILE EXCEL MẪU cho hộp "Dán từ Excel" (29/12/2026) — phần thuần: mẫu đơn nào có cột
 * nào, dòng ví dụ ra sao. Tiêu đề phải là chữ `parsePoPaste` đọc được (test dán lại đủ
 * 15 mẫu); chỉ bày cột mà hộp dán thật sự đưa vào đơn.
 */
export type CotMau = {
  role: PasteRole
  header: string
  rong: number
  /** Cột số để Excel tính được; còn lại là chữ, để "4-6" không bị Excel đổi thành ngày. */
  so: boolean
  vd: string | number
}

/** Hộp dán bỏ qua dòng có tên mở đầu bằng chữ này. */
export const DAU_VI_DU = 'VÍ DỤ:'

type Vd = {
  ten: string
  spec: string
  dvt: string
  sl: number
  gia: number
  usd: number
  chat?: string
}
const VD: Record<PoTemplate, Vd> = {
  accessory: { ten: 'Vít đầu dù inox', spec: '4x20', dvt: 'Con', sl: 5000, gia: 250, usd: 0.01, chat: 'Inox 304' }, // prettier-ignore
  fabric: { ten: 'Vải bọc nệm màu xám', spec: 'Khổ 1.5m', dvt: 'Mét', sl: 120, gia: 85000, usd: 3.4, chat: 'Polyester' }, // prettier-ignore
  aluminium: { ten: 'Nhôm hộp 40x40', spec: '40x40x1.2', dvt: 'Cây', sl: 200, gia: 92000, usd: 3.6 }, // prettier-ignore
  metal_kg: { ten: 'Sắt hộp 30x30', spec: '30x30x1.2x6000', dvt: 'Cây', sl: 50, gia: 19500, usd: 0.8, chat: 'Sắt mạ kẽm' }, // prettier-ignore
  carton: { ten: 'Thùng carton bàn 5 lớp', spec: '900x605x115', dvt: 'Thùng', sl: 300, gia: 32000, usd: 1.3 }, // prettier-ignore
  rattan: { ten: 'Dây mây nhựa màu nâu', spec: '8mm', dvt: 'Kg', sl: 400, gia: 48000, usd: 1.9 }, // prettier-ignore
  paint: { ten: 'Sơn tĩnh điện đen nhám', spec: 'Thùng 20kg', dvt: 'Kg', sl: 120, gia: 80000, usd: 3.2 }, // prettier-ignore
  chemical: { ten: 'Hoá chất tẩy dầu', spec: 'Can 30kg', dvt: 'Kg', sl: 90, gia: 26000, usd: 1 }, // prettier-ignore
  foam: { ten: 'Xốp tấm', spec: '1520x920x10', dvt: 'Tấm', sl: 500, gia: 950000, usd: 38 }, // prettier-ignore
  glass: { ten: 'Kính cường lực mặt bàn', spec: '605x539x5', dvt: 'Tấm', sl: 80, gia: 145000, usd: 5.8, chat: 'Kính trong' }, // prettier-ignore
  wood: { ten: 'Bộ gỗ ghế có tay', spec: '30x60x800', dvt: 'Bộ', sl: 100, gia: 14500000, usd: 580, chat: 'Tràm' }, // prettier-ignore
  mro: { ten: 'Vòng bi 6204', spec: '20x47x14', dvt: 'Cái', sl: 10, gia: 65000, usd: 2.6 }, // prettier-ignore
  label: { ten: 'Tem nhãn thùng', spec: '100x70', dvt: 'Cái', sl: 2000, gia: 450, usd: 0.02, chat: 'Decal giấy' }, // prettier-ignore
  outsourcing: { ten: 'Nệm ngồi ghế đơn', spec: '500x500x80', dvt: 'Cái', sl: 200, gia: 95000, usd: 3.8, chat: 'Mút D25' }, // prettier-ignore
  simple: { ten: 'Băng keo trong', spec: '5cm x 100m', dvt: 'Cuộn', sl: 60, gia: 12000, usd: 0.5 }, // prettier-ignore
}

/** Nhãn cột vật liệu — chỉ mẫu có ô vật liệu đúng nghĩa (mây, sơn, bảo trì mượn ô này). */
const CHAT: Partial<Record<PoTemplate, string>> = {
  accessory: 'Vật liệu',
  fabric: 'Vật liệu',
  metal_kg: 'Vật liệu',
  glass: 'Loại kính',
  wood: 'Loại gỗ',
  label: 'Chất liệu',
  outsourcing: 'Chất liệu',
}

/** Giá trong file mẫu tính theo gì; null = giá của một ĐVT. */
const giaTheo = (t: PoTemplate) => (t === 'foam' ? 'm³' : PO_TEMPLATE_META[t].priceUnit)

/** Mẫu có hai cách tính giá: kính mặc định theo tấm, còn lại theo kg / m³. */
const HAI_CACH: readonly PoTemplate[] = ['aluminium', 'metal_kg', 'wood', 'glass', 'foam']

export function cotMauDan(t: PoTemplate, currency: string): CotMau[] {
  const v = VD[t]
  const c = (role: PasteRole, rong: number, vd: string | number, header = PASTE_ROLE_LABEL[role]): CotMau => ({ role, header, rong, so: typeof vd === 'number', vd }) // prettier-ignore
  const dv = giaTheo(t) ?? (HAI_CACH.includes(t) ? 'đơn vị' : null)
  return [
    c('code', 14, ''),
    c('name', 38, `${DAU_VI_DU} ${v.ten}`),
    ...(t === 'wood' || t === 'outsourcing' ? [c('product', 14, 'SP-01')] : []),
    c('spec', 20, v.spec),
    ...(CHAT[t] ? [c('grade', 16, v.chat ?? '', CHAT[t])] : []),
    c('unit', 9, v.dvt, 'ĐVT'),
    ...(t === 'wood' ? [c('m3', 11, 0.0125, 'm³/SP')] : []),
    ...(t === 'aluminium' ? [c('kgm', 11, 0.503, 'kg/m')] : []),
    c('qty', 12, v.sl),
    c('price', 18, currency === 'VND' ? v.gia : v.usd, `Đơn giá${dv ? `/${dv}` : ''} (${currency})`), // prettier-ignore
    c('note', 26, ''),
  ]
}

/** Vài dòng hướng dẫn đầu file. */
export function huongDanMau(t: PoTemplate, currency: string): string[] {
  const dv = giaTheo(t)
  const doi = dv
    ? `Giá đang tính theo ${dv}. Nếu nhà cung cấp báo giá theo từng đơn vị (cây, tấm, bộ) thì sửa tiêu đề cột giá thành "Đơn giá/đơn vị (${currency})".`
    : t === 'glass'
      ? `Giá đang tính theo tấm. Nếu báo giá theo m² thì sửa tiêu đề cột giá thành "Đơn giá/m² (${currency})".`
      : null
  return [
    'Điền từ dòng dưới ví dụ. Xong thì chép cả hàng tiêu đề và các dòng đã điền, dán vào hộp "Dán từ Excel". Dòng VÍ DỤ được tự bỏ qua.',
    'Bắt buộc có Tên hàng. Có Mã vật tư thì khớp chắc nhất, chưa biết mã thì để trống.',
    ...(doi ? [doi] : []),
  ]
}
